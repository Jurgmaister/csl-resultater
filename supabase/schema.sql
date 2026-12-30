-- CSL Resultater – databaseoppsett for Supabase
-- Kjør hele filen én gang i Supabase: SQL Editor -> New query -> lim inn -> Run.
-- HUSK: bytt ut e-postadressen nederst med din egen før du kjører.

-- Arrangører (de som kan importere og redigere)
create table if not exists public.admins (
  email      text primary key,
  added_at   timestamptz not null default now()
);

create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.admins
    where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;
grant execute on function public.is_admin() to anon, authenticated;

-- Ligaer / serier. Oppsettet (runder, løp, poengskala, divisjoner, logo) ligger i config.
create table if not exists public.leagues (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  config      jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);

-- Førere per liga
create table if not exists public.drivers (
  id          uuid primary key default gen_random_uuid(),
  league_id   uuid not null references public.leagues(id) on delete cascade,
  name        text not null,
  num         text not null default '',
  div         int  not null default 1,
  cust        bigint,
  created_at  timestamptz not null default now()
);
create index if not exists drivers_league_idx on public.drivers(league_id);

-- Resultater per løp (rid = "r1-H" osv). Rader, straff og innstillinger ligger i data.
create table if not exists public.results (
  league_id   uuid not null references public.leagues(id) on delete cascade,
  rid         text not null,
  round       int  not null,
  race        text not null,
  data        jsonb not null,
  updated_at  timestamptz not null default now(),
  primary key (league_id, rid)
);

-- Tilgang: alle kan lese ligaer, førere og resultater. Bare arrangører kan endre.
alter table public.admins  enable row level security;
alter table public.leagues enable row level security;
alter table public.drivers enable row level security;
alter table public.results enable row level security;

drop policy if exists "les ligaer" on public.leagues;
drop policy if exists "arrangor ligaer" on public.leagues;
create policy "les ligaer" on public.leagues for select using (true);
create policy "arrangor ligaer" on public.leagues for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "les forere" on public.drivers;
drop policy if exists "arrangor forere" on public.drivers;
create policy "les forere" on public.drivers for select using (true);
create policy "arrangor forere" on public.drivers for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "les resultater" on public.results;
drop policy if exists "arrangor resultater" on public.results;
create policy "les resultater" on public.results for select using (true);
create policy "arrangor resultater" on public.results for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "arrangor admins" on public.admins;
create policy "arrangor admins" on public.admins for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Sanntid: endringer vises direkte hos alle som har siden åpen
do $$ begin
  begin alter publication supabase_realtime add table public.leagues; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.drivers; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.results; exception when duplicate_object then null; end;
end $$;

-- Første arrangør: BYTT UT med din egen e-post
insert into public.admins (email) values (lower('DIN-EPOST@eksempel.no'))
on conflict do nothing;


-- ================================================================
-- Protestsystem (samme innhold som supabase/protester.sql)
-- ================================================================

-- Stewards: kan behandle og avgjøre protester, men ikke endre oppsett eller resultater.
create table if not exists public.stewards (
  email      text primary key,
  added_at   timestamptz not null default now()
);

create or replace function public.is_steward()
returns boolean
language sql stable security definer set search_path = public
as $$
  select public.is_admin() or exists (
    select 1 from public.stewards
    where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;
grant execute on function public.is_steward() to anon, authenticated;

-- Protestsaker. Saksnummer (no) løper per liga.
create table if not exists public.protests (
  id              uuid primary key default gen_random_uuid(),
  league_id       uuid not null references public.leagues(id) on delete cascade,
  no              int  not null,
  round           int  not null,
  race            text not null,
  by_driver       uuid references public.drivers(id) on delete set null,
  against_driver  uuid references public.drivers(id) on delete set null,
  by_name         text not null default '',
  against_name    text not null default '',
  by_num          text not null default '',
  against_num     text not null default '',
  kind            text not null default '',
  lap             int,
  replay          text not null default '',
  place           text not null default '',
  descr           text not null default '',
  video           text not null default '',
  status          text not null default 'submitted',  -- submitted, review, decided, appealed, closed
  decision        jsonb,
  appeal_by       uuid references public.drivers(id) on delete set null,
  appeal_until    timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (league_id, no)
);
alter table public.protests add column if not exists by_num text not null default '';
alter table public.protests add column if not exists against_num text not null default '';
alter table public.protests add column if not exists against_more jsonb not null default '[]'::jsonb;  -- flere førere i samme protest: [{id, name}]
create index if not exists protests_league_idx on public.protests(league_id);

-- Sakshistorikk. private = bare stewards ser innholdet (vurderinger, utkast og svar sendt før v1.13).
-- token: -1 når en protest eller anke sendes inn, +1 når den gis tilbake. Telles per fører per runde.
create table if not exists public.protest_events (
  id          bigint generated always as identity primary key,
  protest_id  uuid not null references public.protests(id) on delete cascade,
  league_id   uuid not null references public.leagues(id) on delete cascade,
  at          timestamptz not null default now(),
  kind        text not null,
  author      text not null default '',
  user_id     uuid default auth.uid(),
  by_driver   uuid references public.drivers(id) on delete set null,
  round       int,
  token       int not null default 0,
  text        text not null default '',
  video       text not null default '',
  private     boolean not null default false
);
create index if not exists protest_events_league_idx on public.protest_events(league_id);

alter table public.stewards       enable row level security;
alter table public.protests       enable row level security;
alter table public.protest_events enable row level security;

drop policy if exists "arrangor stewards" on public.stewards;
create policy "arrangor stewards" on public.stewards for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "les protester" on public.protests;
drop policy if exists "steward protester" on public.protests;
create policy "les protester"     on public.protests for select using (true);
create policy "steward protester" on public.protests for all to authenticated using (public.is_steward()) with check (public.is_steward());

drop policy if exists "les hendelser" on public.protest_events;
drop policy if exists "steward hendelser" on public.protest_events;
create policy "les hendelser"     on public.protest_events for select using (not private or public.is_steward());
create policy "steward hendelser" on public.protest_events for all to authenticated using (public.is_steward()) with check (public.is_steward());

-- Fjern den første versjonen (innlogging og kobling mellom bruker og fører)
-- Flere videoer i samme innsending: feltet video har én lenke per linje, høyst protest_video_max() stykker.
create or replace function public.protest_video_max() returns int language sql immutable as $$ select 4 $$;
grant execute on function public.protest_video_max() to anon, authenticated;
create or replace function public.protest_vids(p_video text)
returns text
language sql immutable set search_path = public
as $$
  select coalesce(string_agg(v, E'\n' order by n), '') from (
    select left(trim(x, E' \t\r'), 500) v, n from unnest(string_to_array(coalesce(p_video, ''), E'\n')) with ordinality as t(x, n)
    where trim(x, E' \t\r') ~* '^https?://' order by n limit public.protest_video_max()) s
$$;

drop function if exists public.file_protest(uuid, int, text, uuid, text, int, text, text, text, text);
drop function if exists public.protest_quota(uuid, int);
drop function if exists public.protest_reply(uuid, text, text, text);
drop function if exists public.my_driver(uuid);
drop table if exists public.driver_links;

-- Protester igjen for en fører i en runde
create or replace function public.protest_quota(p_league uuid, p_round int, p_driver uuid)
returns int
language sql stable security definer set search_path = public
as $$
  select coalesce(nullif(l.config -> 'protests' ->> 'perRound', '')::int, 2)
       + coalesce((select sum(e.token) from public.protest_events e
                   where e.league_id = p_league and e.round = p_round and e.by_driver = p_driver), 0)::int
  from public.leagues l where l.id = p_league;
$$;
grant execute on function public.protest_quota(uuid, int, uuid) to anon, authenticated;

-- Alle skriveoperasjoner fra førere går gjennom funksjonene under, som sjekker frist,
-- at førerne var med i løpet, video og antall protester.
drop function if exists public.file_protest(uuid, int, text, uuid, text, uuid, text, text, int, text, text, text, text);
create or replace function public.file_protest(
  p_league uuid, p_round int, p_race text, p_by uuid, p_by_num text, p_against uuid, p_against_num text,
  p_kind text, p_lap int, p_replay text, p_place text, p_descr text, p_video text, p_more uuid[] default '{}')
returns int
language plpgsql security definer set search_path = public
as $$
declare
  v_cfg jsonb; v_by text; v_ag text; v_rows jsonb; v_date date; v_end text; v_h int; v_no int; v_id uuid;
  v_more jsonb := '[]'::jsonb; v_mid uuid; v_mname text;
begin
  select config into v_cfg from public.leagues where id = p_league;
  if v_cfg is null then raise exception 'Fant ikke løpsserien.'; end if;
  if coalesce((v_cfg -> 'protests' ->> 'enabled')::boolean, false) is not true then
    raise exception 'Denne løpsserien tar ikke imot protester.'; end if;
  select name into v_by from public.drivers where id = p_by and league_id = p_league;
  select name into v_ag from public.drivers where id = p_against and league_id = p_league;
  if v_by is null then raise exception 'Velg deg selv i førerlisten.'; end if;
  if v_ag is null then raise exception 'Velg føreren du protesterer mot.'; end if;
  if p_by = p_against then raise exception 'Du kan ikke protestere mot deg selv.'; end if;
  select data -> 'rows' into v_rows from public.results where league_id = p_league and rid = 'r' || p_round || '-' || p_race;
  if v_rows is null then raise exception 'Løpet har ikke noe resultat ennå.'; end if;
  if not exists (select 1 from jsonb_array_elements(v_rows) r where lower(trim(r ->> 'name')) = lower(trim(v_by))) then
    raise exception '% var ikke med i dette løpet.', v_by; end if;
  if not exists (select 1 from jsonb_array_elements(v_rows) r where lower(trim(r ->> 'name')) = lower(trim(v_ag))) then
    raise exception '% var ikke med i dette løpet.', v_ag; end if;
  -- Flere førere i samme protest: lagres i against_more som [{id, name}]
  foreach v_mid in array coalesce(p_more, '{}'::uuid[]) loop
    if v_mid = p_against or v_mid = p_by or v_more @> jsonb_build_array(jsonb_build_object('id', v_mid)) then continue; end if;
    select name into v_mname from public.drivers where id = v_mid and league_id = p_league;
    if v_mname is null then raise exception 'Fant ikke en av førerne du protesterer mot.'; end if;
    if not exists (select 1 from jsonb_array_elements(v_rows) r where lower(trim(r ->> 'name')) = lower(trim(v_mname))) then
      raise exception '% var ikke med i dette løpet.', v_mname; end if;
    v_more := v_more || jsonb_build_array(jsonb_build_object('id', v_mid, 'name', v_mname));
  end loop;
  if jsonb_array_length(v_more) > 20 then raise exception 'For mange førere i én protest.'; end if;
  v_date := nullif(v_cfg -> 'rounds' -> (p_round - 1) ->> 'date', '')::date;
  v_end := nullif(v_cfg -> 'rounds' -> (p_round - 1) ->> 'end', '');
  v_h := coalesce(nullif(v_cfg -> 'protests' ->> 'deadlineH', '')::int, 48);
  -- Fristen regnes fra løpsslutt (klokkeslett på runden), ellers fra midnatt etter datoen
  if v_date is not null and now() > ((case when v_end ~ '^\d{1,2}:\d{2}$' then v_date + v_end::time
                                           else (v_date + 1)::timestamp end) at time zone 'Europe/Oslo')
                                    + make_interval(hours => v_h) then
    raise exception 'Protestfristen for denne runden har gått ut.'; end if;
  if coalesce(v_cfg -> 'protests' ->> 'video', 'req') = 'req' and public.protest_vids(p_video) = '' then
    raise exception 'Legg ved en lenke til video (YouTube, Streamable e.l.).'; end if;
  if coalesce(trim(p_descr), '') = '' then raise exception 'Skriv en kort beskrivelse av hendelsen.'; end if;
  if public.protest_quota(p_league, p_round, p_by) <= 0 then
    raise exception '% har ingen protester igjen i denne runden.', v_by; end if;

  perform pg_advisory_xact_lock(hashtext(p_league::text));
  select coalesce(max(no), 0) + 1 into v_no from public.protests where league_id = p_league;
  insert into public.protests (league_id, no, round, race, by_driver, against_driver, by_name, against_name, by_num, against_num,
                               against_more, kind, lap, replay, place, descr, video)
  values (p_league, v_no, p_round, p_race, p_by, p_against, v_by, v_ag, left(coalesce(p_by_num, ''), 10), left(coalesce(p_against_num, ''), 10),
          v_more, left(coalesce(p_kind, ''), 80), p_lap, left(coalesce(p_replay, ''), 20), left(coalesce(p_place, ''), 80),
          left(p_descr, 4000), public.protest_vids(p_video))
  returning id into v_id;
  insert into public.protest_events (protest_id, league_id, kind, author, by_driver, round, token, text, video)
  values (v_id, p_league, 'submitted', v_by, p_by, p_round, -1, left(p_descr, 4000), public.protest_vids(p_video));
  return v_no;
end;
$$;
grant execute on function public.file_protest(uuid, int, text, uuid, text, uuid, text, text, int, text, text, text, text, uuid[]) to anon, authenticated;

-- Svar eller nytt bevis før avgjørelsen (koster ingen protest, synlig for alle i sakshistorikken),
-- eller anke etter avgjørelsen (koster én protest, vises i sakshistorikken).
-- p_driver må være en av de to førerne i saken.
create or replace function public.protest_reply(p_protest uuid, p_driver uuid, p_kind text, p_text text, p_video text)
returns void
language plpgsql security definer set search_path = public
as $$
declare p public.protests; v_name text;
begin
  select * into p from public.protests where id = p_protest;
  if p.id is null then raise exception 'Fant ikke saken.'; end if;
  if p_driver is null or not (p_driver = p.by_driver or p_driver = p.against_driver
                              or p.against_more @> jsonb_build_array(jsonb_build_object('id', p_driver))) then
    raise exception 'Bare førerne i saken kan svare eller anke.'; end if;
  if coalesce(trim(p_text), '') = '' then raise exception 'Skriv en tekst.'; end if;
  select name into v_name from public.drivers where id = p_driver;
  if p_kind = 'response' then
    if p.status not in ('submitted', 'review', 'appealed') then
      raise exception 'Saken er avgjort. Du kan anke i stedet.'; end if;
    insert into public.protest_events (protest_id, league_id, kind, author, by_driver, round, token, text, video, private)
    values (p.id, p.league_id, 'response', v_name, p_driver, p.round, 0, left(p_text, 4000), public.protest_vids(p_video), false);
  elsif p_kind = 'appeal' then
    if p.status <> 'decided' then raise exception 'Bare avgjorte saker kan ankes.'; end if;
    if p.appeal_until is null then raise exception 'Denne avgjørelsen kan ikke ankes.'; end if;
    if now() > p.appeal_until then raise exception 'Ankefristen har gått ut.'; end if;
    if public.protest_quota(p.league_id, p.round, p_driver) <= 0 then
      raise exception '% har ingen protester igjen i denne runden. En anke koster én.', v_name; end if;
    update public.protests set status = 'appealed', appeal_by = p_driver, updated_at = now() where id = p.id;
    insert into public.protest_events (protest_id, league_id, kind, author, by_driver, round, token, text, video)
    values (p.id, p.league_id, 'appeal', v_name, p_driver, p.round, -1, left(p_text, 4000), public.protest_vids(p_video));
  else
    raise exception 'Ukjent type.';
  end if;
end;
$$;
grant execute on function public.protest_reply(uuid, uuid, text, text, text) to anon, authenticated;

-- Sanntid
do $$ begin
  begin alter publication supabase_realtime add table public.protests; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.protest_events; exception when duplicate_object then null; end;
end $$;


-- ================================================================
-- Passord for brukere (samme innhold som supabase/passord.sql)
-- ================================================================

create extension if not exists pgcrypto with schema extensions;

-- Setter nytt passord på kontoen med denne e-posten og bekrefter e-posten.
-- Gir false hvis kontoen ikke finnes. Bare arrangører (admins) kan bruke den.
create or replace function public.admin_set_password(p_email text, p_password text)
returns boolean
language plpgsql security definer set search_path = public, extensions, auth
as $$
declare n int;
begin
  if not public.is_admin() then raise exception 'Bare arrangører kan sette passord.'; end if;
  if length(coalesce(p_password, '')) < 8 then raise exception 'Passordet må ha minst 8 tegn.'; end if;
  update auth.users
     set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf')),
         email_confirmed_at = coalesce(email_confirmed_at, now()),
         updated_at = now()
   where lower(email) = lower(trim(p_email));
  get diagnostics n = row_count;
  return n > 0;
end;
$$;
revoke all on function public.admin_set_password(text, text) from public, anon;
grant execute on function public.admin_set_password(text, text) to authenticated;

-- Gir de av e-postene som har en konto (små bokstaver). Brukes for å vise «ingen konto» i Oppsett.
create or replace function public.admin_accounts(p_emails text[])
returns text[]
language sql stable security definer set search_path = public, auth
as $$
  select coalesce(array_agg(lower(u.email)), '{}')
    from auth.users u
   where public.is_admin() and lower(u.email) = any (select lower(trim(e)) from unnest(p_emails) e);
$$;
revoke all on function public.admin_accounts(text[]) from public, anon;
grant execute on function public.admin_accounts(text[]) to authenticated;


-- Navn på arrangører og stewards (samme innhold som supabase/navn.sql)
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


-- Skjulte ligaer (samme innhold som supabase/skjult-liga.sql). Erstatter lesereglene over.
-- En skjult liga, med førere, resultater og protester, kan bare leses av arrangører (is_admin()),
-- og av stewards når ligaen er testmiljø (leagues.config.test = true).

drop policy if exists "les ligaer" on public.leagues;
create policy "les ligaer" on public.leagues for select
  using (coalesce((config ->> 'hidden')::boolean, false) = false or public.is_admin()
    or (public.is_steward() and coalesce((config ->> 'test')::boolean, false)));

-- Resten følger ligaen: raden kan leses bare hvis ligaen kan leses
drop policy if exists "les forere" on public.drivers;
create policy "les forere" on public.drivers for select
  using (exists (select 1 from public.leagues l where l.id = league_id));

drop policy if exists "les resultater" on public.results;
create policy "les resultater" on public.results for select
  using (exists (select 1 from public.leagues l where l.id = league_id));

drop policy if exists "les protester" on public.protests;
create policy "les protester" on public.protests for select
  using (exists (select 1 from public.leagues l where l.id = league_id));

drop policy if exists "les hendelser" on public.protest_events;
create policy "les hendelser" on public.protest_events for select
  using ((not private or public.is_steward()) and exists (select 1 from public.leagues l where l.id = league_id));


-- Varsel på Discord ved ny protest og anke (samme innhold som supabase/discord.sql)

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

-- ============================================================
-- Hall of Fame og Race podiums (på tvers av ligaene)
-- hall_series: én rad per avsluttet sesong, med sammenlagtpall og pallen i hvert løp.
--   podium = ["1.", "2.", "3."], races = [{"l": "R1 Heat", "t": "bane", "p": ["1.", "2.", "3."]}]
--   league_id = ligaen på siden sesongen kommer fra (null for historikk). Slettes ligaen, blir sesongen stående.
-- hall_config: én rad. public = vises for alle, ellers bare for arrangører.
--   aliases = {"navn i små bokstaver": "navnet føreren skal telles under"}, flags = {"navn i små bokstaver": "no"}
-- ============================================================
create table if not exists public.hall_series (
  id         uuid primary key default gen_random_uuid(),
  league_id  uuid unique references public.leagues(id) on delete set null,
  name       text not null check (length(trim(name)) > 0),
  car        text not null default '',
  start_m    text not null default '' check (start_m = '' or start_m ~ '^\d{4}-\d{2}$'),
  end_m      text not null default '' check (end_m = '' or end_m ~ '^\d{4}-\d{2}$'),
  podium     jsonb not null default '[]',
  races      jsonb not null default '[]',
  sort       int not null default 0,
  updated_at timestamptz not null default now()
);
create table if not exists public.hall_config (
  id      int primary key default 1 check (id = 1),
  public  boolean not null default false,
  aliases jsonb not null default '{}',
  flags   jsonb not null default '{}'
);
insert into public.hall_config (id) values (1) on conflict do nothing;

create or replace function public.hall_public()
returns boolean
language sql stable security definer set search_path = public
as $$ select coalesce((select c.public from public.hall_config c where c.id = 1), false) $$;
grant execute on function public.hall_public() to anon, authenticated;

alter table public.hall_series enable row level security;
alter table public.hall_config enable row level security;
grant select on public.hall_series, public.hall_config to anon, authenticated;
grant insert, update, delete on public.hall_series, public.hall_config to authenticated;

drop policy if exists "les hall serier" on public.hall_series;
create policy "les hall serier" on public.hall_series for select using (public.hall_public() or public.is_admin());
drop policy if exists "arrangor hall serier" on public.hall_series;
create policy "arrangor hall serier" on public.hall_series for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "les hall oppsett" on public.hall_config;
create policy "les hall oppsett" on public.hall_config for select using (public.hall_public() or public.is_admin());
drop policy if exists "arrangor hall oppsett" on public.hall_config;
create policy "arrangor hall oppsett" on public.hall_config for all to authenticated using (public.is_admin()) with check (public.is_admin());


-- Opplasting av video i protester (samme innhold som supabase/video.sql)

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
