-- CSL Resultater – navn på arrangører og stewards
-- Kjør hele filen i Supabase: SQL Editor -> New query -> lim inn -> Run. Kan kjøres flere ganger.
-- Navnet vises bare internt for stewards (sakshistorikken). Utad står det «Stewards».

alter table public.admins   add column if not exists name text not null default '';
alter table public.stewards add column if not exists name text not null default '';

-- Kobler bruker-ID (protest_events.user_id) til navn. Bare for stewards og arrangører.
create or replace function public.staff_names()
returns table(user_id uuid, name text)
language sql stable security definer set search_path = public, auth
as $$
  select u.id, coalesce(nullif(s.name, ''), nullif(a.name, ''), u.email::text)
  from auth.users u
  left join public.stewards s on lower(s.email) = lower(u.email)
  left join public.admins   a on lower(a.email) = lower(u.email)
  where public.is_steward() and (s.email is not null or a.email is not null);
$$;
revoke all on function public.staff_names() from public, anon;
grant execute on function public.staff_names() to authenticated;
