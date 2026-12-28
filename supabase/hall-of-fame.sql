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
