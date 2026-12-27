-- TrailLink: ride plans shared with a ride group. A plan is the route (points along the trails), its climbs and a name.
-- Everyone in the group can see it; only the rider who shared it can change or remove it. Safe to run more than once.
create table if not exists public.group_plans (
  id         uuid primary key,
  group_id   uuid not null references public.groups (id) on delete cascade,
  rider_id   uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 60),
  data       jsonb not null check (pg_column_size(data) < 600000),
  updated_at timestamptz not null default now()
);
create index if not exists group_plans_group on public.group_plans (group_id);
alter table public.group_plans enable row level security;
drop policy if exists "members see plans" on public.group_plans;
create policy "members see plans" on public.group_plans for select to authenticated using (public.is_group_member(group_id));
drop policy if exists "share own plan" on public.group_plans;
create policy "share own plan" on public.group_plans for insert to authenticated with check (rider_id = auth.uid() and public.is_group_member(group_id));
drop policy if exists "change own plan" on public.group_plans;
create policy "change own plan" on public.group_plans for update to authenticated using (rider_id = auth.uid()) with check (rider_id = auth.uid() and public.is_group_member(group_id));
drop policy if exists "remove own plan" on public.group_plans;
create policy "remove own plan" on public.group_plans for delete to authenticated using (rider_id = auth.uid());
revoke all on public.group_plans from anon, authenticated;
grant select, insert, update, delete on public.group_plans to authenticated;
