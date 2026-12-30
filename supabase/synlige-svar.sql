-- Svar og nye bevis fra førerne i en protestsak blir synlige for alle. Kjøres i Supabase (SQL Editor → New query → lim inn alt → Run).
-- Trygg å kjøre flere ganger. Krever at flere-videoer.sql er kjørt.
-- Vurderinger, utkast og interne notater fra stewards er fortsatt skjult uten innlogging.
-- Eldre svar åpnes av den siste linjen (de ble sendt med beskjeden «Bare stewards ser svaret»).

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

update public.protest_events set private = false where kind = 'response' and private;
