-- CSL Resultater – skjulte ligaer (leagues.config.hidden = true)
-- Kjør hele filen i Supabase: SQL Editor -> New query -> lim inn -> Run. Kan kjøres flere ganger.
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
