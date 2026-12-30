-- CSL Resultater – protest mot flere førere
-- Kjør hele filen i Supabase: SQL Editor -> New query -> lim inn -> Run. Kan kjøres flere ganger.
-- Legger til kolonnen against_more (flere førere i samme protest) og oppdaterer file_protest og protest_reply.

alter table public.protests add column if not exists against_more jsonb not null default '[]'::jsonb;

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
