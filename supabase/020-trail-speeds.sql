-- TrailLink: how fast riders actually ride each trail, measured from recorded rides.
-- The phone matches each finished ride to the trail sections it rode (official trail ids) and uploads one row per
-- ride, trail and direction: meters and MOVING seconds (stops left out). Riders see only their own rows; everyone
-- sees the pooled numbers in trail_speed_stats, and only once a trail has at least 3 rides by at least 2 riders,
-- so nobody's own speed can be picked out.
create table if not exists public.trail_speeds (
  rider_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  ride_id  text not null check (char_length(ride_id) <= 60),
  tid      text not null check (char_length(tid) <= 200),
  fwd      boolean not null,            -- rode the way the trail line is drawn (true) or against it
  meters   real not null check (meters > 0 and meters < 500000),
  secs     real not null check (secs > 0 and secs < 86400),
  rode_at  timestamptz not null,
  primary key (rider_id, ride_id, tid, fwd)
);
create index if not exists trail_speeds_tid on public.trail_speeds (tid);
alter table public.trail_speeds enable row level security;
drop policy if exists "own speeds read" on public.trail_speeds;
create policy "own speeds read" on public.trail_speeds for select to authenticated using (rider_id = auth.uid());
drop policy if exists "own speeds add" on public.trail_speeds;
create policy "own speeds add" on public.trail_speeds for insert to authenticated with check (rider_id = auth.uid());
drop policy if exists "own speeds remove" on public.trail_speeds;
create policy "own speeds remove" on public.trail_speeds for delete to authenticated using (rider_id = auth.uid());
grant select, insert, delete on public.trail_speeds to authenticated;

-- Pooled typical speed per trail (median of per-ride moving speeds, last 3 years), overall and each way.
-- Runs as the view owner, so it can pool everyone's rows while the table itself stays private.
create or replace view public.trail_speed_stats as
with per as (
  select tid, fwd, rider_id, meters / secs as mps
  from public.trail_speeds
  where meters >= 150 and secs >= 20 and rode_at > now() - interval '3 years'
)
select tid,
  percentile_cont(0.5) within group (order by mps)::real as mps,
  (percentile_cont(0.5) within group (order by mps) filter (where fwd))::real as mps_fwd,
  (percentile_cont(0.5) within group (order by mps) filter (where not fwd))::real as mps_rev,
  count(*)::int as rides,
  count(distinct rider_id)::int as riders
from per
group by tid
having count(*) >= 3 and count(distinct rider_id) >= 2;
grant select on public.trail_speed_stats to authenticated;
revoke all on public.trail_speed_stats from anon;
do $$ begin if exists (select 1 from pg_roles where rolname = 'service_role') then grant all on public.trail_speeds to service_role; grant select on public.trail_speed_stats to service_role; end if; end $$;
