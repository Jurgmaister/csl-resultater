-- CSL Resultater – varsel på Discord ved ny protest og anke
-- Kjør hele filen i Supabase: SQL Editor -> New query -> lim inn -> Run. Kan kjøres flere ganger.
-- Webhook-adressen legges IKKE inn her, men på nettsiden: Oppsett liga -> Discord-varsler.
-- (Samme innhold som nederst i schema.sql.)

create extension if not exists pg_net;

-- Webhook per liga. Den som har adressen, kan poste i kanalen, så bare arrangører kan lese den.
create table if not exists public.discord_hooks (
  league_id   uuid primary key references public.leagues(id) on delete cascade,
  url         text not null check (url ~ '^https://((ptb|canary)\.)?discord(app)?\.com/api/webhooks/[0-9]+/[A-Za-z0-9_-]+$'),
  updated_at  timestamptz not null default now()
);

-- Egen webhook for stewardenes kanal (samme varsler, men uten tagging). Samme adresse kan brukes i flere ligaer.
create table if not exists public.discord_steward_hooks (
  league_id   uuid primary key references public.leagues(id) on delete cascade,
  url         text not null check (url ~ '^https://((ptb|canary)\.)?discord(app)?\.com/api/webhooks/[0-9]+/[A-Za-z0-9_-]+$'),
  updated_at  timestamptz not null default now()
);

-- Discord-ID per fører, brukt til å tagge. Nøkkelen er navnet (som CORE.norm), så ID-en gjelder i alle ligaer.
create table if not exists public.discord_ids (
  name_key    text primary key,
  discord_id  text not null check (discord_id ~ '^[0-9]{17,20}$')
);

alter table public.discord_hooks enable row level security;
alter table public.discord_ids   enable row level security;
drop policy if exists "arrangor discord hooks" on public.discord_hooks;
create policy "arrangor discord hooks" on public.discord_hooks for all to authenticated using (public.is_admin()) with check (public.is_admin());
alter table public.discord_steward_hooks enable row level security;
drop policy if exists "arrangor discord steward hooks" on public.discord_steward_hooks;
create policy "arrangor discord steward hooks" on public.discord_steward_hooks for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "arrangor discord ids" on public.discord_ids;
create policy "arrangor discord ids" on public.discord_ids for all to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.discord_hooks, public.discord_steward_hooks, public.discord_ids from anon;
grant select, insert, update, delete on public.discord_hooks, public.discord_steward_hooks, public.discord_ids to authenticated;

-- Tekst uten linjeskift og uten virkning som Discord-formatering
create or replace function public.discord_esc(p text)
returns text
language sql immutable set search_path = public
as $$
  select regexp_replace(left(regexp_replace(trim(coalesce(p, '')), '\s+', ' ', 'g'), 80), '([\\*_~`|<>\[\]#@:])', '\\\1', 'g');
$$;

create or replace function public.discord_id_of(p_name text)
returns text
language sql stable security definer set search_path = public
as $$
  select discord_id from public.discord_ids
  where name_key = lower(regexp_replace(trim(normalize(coalesce(p_name, ''), NFC)), '\s+', ' ', 'g'));
$$;

-- Sender én melding. Bare førerne i p_ids kan bli tagget, aldri @everyone eller roller.
-- p_steward = true sender til stewardenes kanal.
drop function if exists public.discord_post(uuid, text, text[]);
create or replace function public.discord_post(p_league uuid, p_text text, p_ids text[], p_steward boolean default false)
returns bigint
language plpgsql security definer set search_path = public
as $$
declare v_url text; v_req bigint;
begin
  if p_steward then select url into v_url from public.discord_steward_hooks where league_id = p_league;
  else select url into v_url from public.discord_hooks where league_id = p_league; end if;
  if v_url is null then return null; end if;
  select net.http_post(
    url := v_url,
    body := jsonb_build_object('username', 'CSL Resultater', 'content', left(p_text, 2000), 'flags', 4,
              'allowed_mentions', jsonb_build_object('parse', '[]'::jsonb, 'users', to_jsonb(coalesce(p_ids, '{}'::text[])))),
    headers := '{"Content-Type": "application/json"}'::jsonb) into v_req;
  return v_req;
end;
$$;

-- Melding for en ny protest (p_appeal_by = null, p_appeal = false) eller en anke
create or replace function public.discord_protest(p public.protests, p_appeal boolean, p_appeal_by uuid, p_at timestamptz)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_name text; v_cfg jsonb; v_h int; v_race text; v_track text; v_by text; v_mot text; v_who text; v_ids text[];
  v_link text; v_txt text; v_st text; v_names text; v_accused jsonb; v_to jsonb;
begin
  if not exists (select 1 from public.discord_hooks where league_id = p.league_id)
    and not exists (select 1 from public.discord_steward_hooks where league_id = p.league_id) then return; end if;
  select name, config into v_name, v_cfg from public.leagues where id = p.league_id;
  if coalesce((v_cfg ->> 'hidden')::boolean, false) then return; end if;

  select r ->> 'label' into v_race from jsonb_array_elements(coalesce(v_cfg -> 'races', '[]'::jsonb)) r where r ->> 'key' = p.race limit 1;
  v_track := trim(coalesce(v_cfg -> 'rounds' -> (p.round - 1) ->> 'track', ''));
  v_h := coalesce(nullif(v_cfg -> 'protests' ->> 'responseH', '')::int, 24);
  v_link := 'https://resultater.nsrc.no/?liga=' || coalesce(nullif(v_cfg ->> 'slug', ''), p.league_id::text) || '&side=protester&sak=' || p.no;

  v_by := coalesce((select name from public.drivers where id = p.by_driver), p.by_name);
  select jsonb_agg(coalesce(d.name, x.n) order by x.o) into v_accused
    from (select 0 as o, p.against_driver as id, p.against_name as n
          union all
          select m.ord::int, (m.v ->> 'id')::uuid, m.v ->> 'name'
            from jsonb_array_elements(coalesce(p.against_more, '[]'::jsonb)) with ordinality m(v, ord)) x
    left join public.drivers d on d.id = x.id;

  -- Hvem som bør svare: den det protesteres mot, eller motparten når saken er anket (som CORE.responseStatus)
  v_to := case when not p_appeal or p_appeal_by = p.by_driver then v_accused
               when p.by_driver is not null then jsonb_build_array(v_by) else '[]'::jsonb end;

  select string_agg('**' || public.discord_esc(n) || '**', ', ' order by o) into v_mot from jsonb_array_elements_text(v_accused) with ordinality t(n, o);
  select string_agg(coalesce('<@' || public.discord_id_of(n) || '>', '**' || public.discord_esc(n) || '**'), ', ' order by o),
         array_agg(public.discord_id_of(n)) filter (where public.discord_id_of(n) is not null),
         string_agg('**' || public.discord_esc(n) || '**', ', ' order by o)
    into v_who, v_ids, v_names from jsonb_array_elements_text(v_to) with ordinality t(n, o);

  v_txt := case when p_appeal then '⚖️ **Anke: ' else '🚩 **Ny protest: ' end || public.discord_esc(v_name) || ', sak ' || p.no || '**' || E'\n'
    || 'R' || p.round || case when v_track <> '' then ' ' || public.discord_esc(v_track) else '' end
    || ' · ' || public.discord_esc(coalesce(v_race, p.race)) || case when p.lap is not null then ' · Runde ' || p.lap else '' end || E'\n'
    || public.discord_esc(v_by) || ' mot ' || v_mot || E'\n';
  if p_appeal then
    v_txt := v_txt || 'Anket av ' || public.discord_esc((select name from public.drivers where id = p_appeal_by)) || E'\n';
  end if;
  v_txt := v_txt || E'\n';
  v_st := v_txt || case when v_names is not null and v_h > 0
    then 'Svarfrist for ' || v_names || ': <t:' || floor(extract(epoch from p_at + make_interval(hours => v_h)))::bigint || ':F>' || E'\n' else '' end;
  if v_who is not null then
    v_txt := v_txt || v_who || ': ' || case when p_appeal then 'avgjørelsen er anket.' when jsonb_array_length(v_to) > 1 then 'dere har fått en protest mot dere.' else 'du har fått en protest mot deg.' end
      || ' Legg inn din versjon og eventuelt video'
      -- <t:…> vises i leserens egen tidssone
      || case when v_h > 0 then ' innen <t:' || floor(extract(epoch from p_at + make_interval(hours => v_h)))::bigint || ':F>' else '' end || '.' || E'\n';
  end if;
  -- Lenken går alltid med, også når mange førere gjør teksten lang
  -- Hver kanal for seg, så en feil i den ene ikke stopper den andre
  begin
    perform public.discord_post(p.league_id, left(v_txt, 1800) || '[Åpne saken' || case when v_who is not null then ' og svar' else '' end || '](' || v_link || ')', v_ids);
  exception when others then raise warning 'Discord-varsel feilet: %', sqlerrm; end;
  begin
    perform public.discord_post(p.league_id, left(v_st, 1800) || '[Åpne saken](' || v_link || ')', null, true);
  exception when others then raise warning 'Discord-varsel til stewards feilet: %', sqlerrm; end;
end;
$$;

-- Utløsere. En feil i varselet skal aldri stoppe selve protesten.
create or replace function public.discord_on_protest()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  begin perform public.discord_protest(new, false, null, new.created_at);
  exception when others then raise warning 'Discord-varsel feilet: %', sqlerrm; end;
  return new;
end;
$$;
create or replace function public.discord_on_appeal()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare p public.protests;
begin
  begin
    select * into p from public.protests where id = new.protest_id;
    perform public.discord_protest(p, true, new.by_driver, new.at);
  exception when others then raise warning 'Discord-varsel feilet: %', sqlerrm; end;
  return new;
end;
$$;
drop trigger if exists discord_ny_protest on public.protests;
create trigger discord_ny_protest after insert on public.protests for each row execute function public.discord_on_protest();
drop trigger if exists discord_anke on public.protest_events;
create trigger discord_anke after insert on public.protest_events for each row when (new.kind = 'appeal') execute function public.discord_on_appeal();

-- Testmelding fra Oppsett liga. Gir et nummer som discord_result bruker til å finne svaret fra Discord.
drop function if exists public.discord_test(uuid);
create or replace function public.discord_test(p_league uuid, p_steward boolean default false)
returns bigint
language plpgsql security definer set search_path = public
as $$
declare v_name text;
begin
  if not public.is_admin() then raise exception 'Bare arrangører kan sende testmelding.'; end if;
  select name into v_name from public.leagues where id = p_league;
  return public.discord_post(p_league, '✅ Test: varsler om protester i **' || public.discord_esc(v_name) || '** kommer i denne kanalen.', null, p_steward);
end;
$$;
-- HTTP-status fra Discord (204 = levert), 0 = fikk ikke kontakt, null = ikke svar ennå
create or replace function public.discord_result(p_id bigint)
returns int
language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'Bare arrangører kan se dette.'; end if;
  return (select coalesce(status_code, 0) from net._http_response where id = p_id);
end;
$$;

revoke all on function public.discord_esc(text), public.discord_id_of(text), public.discord_post(uuid, text, text[], boolean),
  public.discord_protest(public.protests, boolean, uuid, timestamptz), public.discord_on_protest(), public.discord_on_appeal(),
  public.discord_test(uuid, boolean), public.discord_result(bigint) from public, anon, authenticated;
grant execute on function public.discord_test(uuid, boolean), public.discord_result(bigint) to authenticated;
