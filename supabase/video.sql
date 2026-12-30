-- Opplasting av video i protester. Kjøres i Supabase (SQL Editor → New query → lim inn alt → Run). Trygg å kjøre flere ganger.
-- Videoene ligger i bøtten «protest-video»: maks 50 MB per fil (grensen på gratisplanen), bare MP4, WebM og MOV.
-- Alle med lenken kan spille av en video, men ingen kan liste dem opp. Videoer i protester, svar og anker vises for alle som kan se saken.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('protest-video', 'protest-video', true, 52428800, array['video/mp4', 'video/webm', 'video/quicktime'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Kan det lastes opp video i denne ligaen nå? Ligaen må ta imot protester og opplasting (config.protests.upload),
-- det må være plass igjen (900 MB av 1 GB), og høyst 40 videoer per time på tvers av ligaene.
create or replace function public.protest_upload_ok(p_league uuid)
returns boolean
language sql stable security definer set search_path = public, storage
as $$
  select exists (select 1 from public.leagues l where l.id = p_league
      and coalesce((l.config -> 'protests' ->> 'enabled')::boolean, false)
      and coalesce((l.config -> 'protests' ->> 'upload')::boolean, true)
      and (coalesce((l.config ->> 'hidden')::boolean, false) = false or public.is_admin()
        or (public.is_steward() and coalesce((l.config ->> 'test')::boolean, false))))
    and (select coalesce(sum((o.metadata ->> 'size')::bigint), 0) from storage.objects o where o.bucket_id = 'protest-video') < 900 * 1024 * 1024::bigint
    and (select count(*) from storage.objects o where o.bucket_id = 'protest-video' and o.created_at > now() - interval '1 hour') < 40
$$;
grant execute on function public.protest_upload_ok(uuid) to anon, authenticated;

-- Filnavnet må være {liga-ID}/{tilfeldig ID}.{mp4|webm|mov}
create or replace function public.protest_upload_name_ok(p_name text)
returns boolean
language plpgsql stable security definer set search_path = public
as $$
begin
  if p_name !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(mp4|webm|mov)$' then return false; end if;
  return public.protest_upload_ok(split_part(p_name, '/', 1)::uuid);
end;
$$;
grant execute on function public.protest_upload_name_ok(text) to anon, authenticated;

drop policy if exists "last opp protestvideo" on storage.objects;
create policy "last opp protestvideo" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'protest-video' and public.protest_upload_name_ok(name));
drop policy if exists "arrangor les protestvideo" on storage.objects;
create policy "arrangor les protestvideo" on storage.objects for select to authenticated
  using (bucket_id = 'protest-video' and public.is_admin());
drop policy if exists "arrangor slett protestvideo" on storage.objects;
create policy "arrangor slett protestvideo" on storage.objects for delete to authenticated
  using (bucket_id = 'protest-video' and public.is_admin());

-- Oversikt for arrangører (Admin). done = saken er ferdig og kan ikke lenger ankes, eller videoen hører ikke til noen sak
-- (saken er slettet, eller innsendingen ble aldri fullført; et døgn gammel, så pågående innsendinger ikke rammes).
create or replace function public.protest_videos()
returns table (name text, size bigint, created_at timestamptz, league text, no int, status text, done boolean)
language sql stable security definer set search_path = public, storage
as $$
  select o.name, coalesce((o.metadata ->> 'size')::bigint, 0), o.created_at, l.name, p.no, p.status,
    case when p.id is null then o.created_at < now() - interval '1 day'
         else p.status = 'closed' or (p.status = 'decided' and (p.appeal_until is null or p.appeal_until < now())) end
  from storage.objects o
  left join lateral (
    select x.* from public.protests x
    where x.video like '%/protest-video/' || o.name || '%'
       or exists (select 1 from public.protest_events e where e.protest_id = x.id and e.video like '%/protest-video/' || o.name || '%')
    limit 1) p on true
  left join public.leagues l on l.id::text = split_part(o.name, '/', 1)
  where o.bucket_id = 'protest-video' and public.is_admin()
  order by o.created_at desc
$$;
revoke all on function public.protest_videos() from public, anon;
grant execute on function public.protest_videos() to authenticated;
