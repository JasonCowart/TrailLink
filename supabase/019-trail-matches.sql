-- TrailLink: rider trails found in the official trail data by a data update.
-- Filled by data/match-rider-trails.mjs after each trail-data build (whole table replaced each run).
-- Nothing is ever deleted from rider_trails: a match only hides the duplicate line in the app, combines its
-- ratings with the official trail's, and keeps "First mapped by" credit.
create table if not exists public.trail_matches (
  rider_trail_id uuid primary key references public.rider_trails (id) on delete cascade,
  tid        text not null check (char_length(tid) <= 200),
  name       text check (char_length(name) <= 120),
  overlap    real not null check (overlap between 0 and 1),
  matched_at timestamptz not null default now()
);
alter table public.trail_matches enable row level security;
drop policy if exists "matches readable" on public.trail_matches;
create policy "matches readable" on public.trail_matches for select to authenticated using (true);
grant select on public.trail_matches to authenticated;
do $$ begin if exists (select 1 from pg_roles where rolname = 'service_role') then grant all on public.trail_matches to service_role; end if; end $$;
