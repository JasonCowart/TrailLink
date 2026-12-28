-- TrailLink: following a group from home, and "back by" times with an overdue alert. Safe to run more than once.
-- Owner's choices (2026-12-27): app notifications (no texts or emails); people at home can watch the group and its
-- chat if they want to; the overdue alert reaches them separately, whatever they chose for the chat.

-- A member can follow from home (not riding), and can turn chat notifications off. SOS always gets through.
alter table public.group_members add column if not exists watching boolean not null default false;
alter table public.group_members add column if not exists chat_alerts boolean not null default true;
grant update (sharing, watching, chat_alerts) on public.group_members to authenticated;

-- When a rider expects to be back. One row per rider and group; "I'm back" removes it.
create table if not exists public.group_back_by (
  group_id    uuid not null,
  rider_id    uuid not null,
  back_by     timestamptz not null,
  set_at      timestamptz not null default now(),
  lat         double precision check (lat between -90 and 90),    -- last known place, shown only once the rider is late
  lon         double precision check (lon between -180 and 180),  -- (or if they share their location anyway)
  seen_at     timestamptz,
  reminded_at timestamptz,          -- the rider was asked "are you back?"
  late_at     timestamptz,          -- the overdue alert went out
  told        int not null default 0, -- phones it reached
  tried_at    timestamptz, tries int not null default 0,
  primary key (group_id, rider_id),
  foreign key (group_id, rider_id) references public.group_members (group_id, rider_id) on delete cascade
);
alter table public.group_back_by enable row level security; -- no policies: only through the functions below
revoke all on public.group_back_by from anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant select, update on public.group_back_by to service_role';
  end if;
end $$;

create schema if not exists private;
-- Asks the "push" function to notify phones. Never stops what the rider was doing.
create or replace function private.push_back_by(p_group uuid, p_rider uuid, p_what text) returns void language plpgsql security definer set search_path = public, private as $$
declare cfg private.push_config;
begin
  select * into cfg from private.push_config where id = 1;
  if cfg.url is null or to_regnamespace('net') is null then return; end if;
  perform net.http_post(url := cfg.url, body := jsonb_build_object('back_by', jsonb_build_object('group_id', p_group, 'rider_id', p_rider, 'what', p_what)),
    headers := jsonb_build_object('content-type', 'application/json', 'x-push-secret', cfg.secret));
exception when others then null;
end $$;

-- Set or change my time. After an alert, a new time tells people that I'm OK but later.
create or replace function public.set_back_by(p_group uuid, p_at timestamptz, p_lat double precision default null, p_lon double precision default null) returns void language plpgsql security definer set search_path = public, private as $$
declare was_late boolean;
begin
  if not public.is_group_member(p_group) then raise exception 'You are not in that group.' using errcode = '42501'; end if;
  if p_at < now() - interval '1 minute' or p_at > now() + interval '7 days' then raise exception 'Pick a time in the next 7 days.' using errcode = '22023'; end if;
  select late_at is not null into was_late from public.group_back_by where group_id = p_group and rider_id = auth.uid();
  insert into public.group_back_by as b (group_id, rider_id, back_by, lat, lon, seen_at)
    values (p_group, auth.uid(), p_at, p_lat, p_lon, case when p_lat is null then null else now() end)
  on conflict (group_id, rider_id) do update set back_by = excluded.back_by, set_at = now(),
    lat = coalesce(excluded.lat, b.lat), lon = coalesce(excluded.lon, b.lon), seen_at = coalesce(excluded.seen_at, b.seen_at),
    reminded_at = null, late_at = null, told = 0, tried_at = null, tries = 0;
  if was_late then perform private.push_back_by(p_group, auth.uid(), 'later'); end if;
end $$;

-- I'm back. People who got an overdue alert hear that all is well.
create or replace function public.im_back(p_group uuid) returns void language plpgsql security definer set search_path = public, private as $$
declare was_late boolean;
begin
  delete from public.group_back_by where group_id = p_group and rider_id = auth.uid() returning late_at is not null into was_late;
  if was_late then perform private.push_back_by(p_group, auth.uid(), 'back'); end if;
end $$;

-- Where I am, for whoever would have to look for me. Only while I have a time set.
create or replace function public.back_by_spot(p_group uuid, p_lat double precision, p_lon double precision) returns void language sql security definer set search_path = public as $$
  update public.group_back_by set lat = p_lat, lon = p_lon, seen_at = now() where group_id = p_group and rider_id = auth.uid()
$$;

-- The group's times. The last known place is hidden until the alert goes out, unless the rider shares their location.
create or replace function public.back_by_list(p_group uuid) returns table (rider_id uuid, back_by timestamptz, late boolean, told int, seen_at timestamptz, lat double precision, lon double precision)
language sql stable security definer set search_path = public as $$
  select b.rider_id, b.back_by, b.late_at is not null, b.told, case when v.ok then b.seen_at end, case when v.ok then b.lat end, case when v.ok then b.lon end
  from public.group_back_by b
  cross join lateral (select b.rider_id = auth.uid() or b.late_at is not null or public.is_sharing(b.group_id, b.rider_id) as ok) v
  where b.group_id = p_group and public.is_group_member(p_group)
$$;

-- Every minute: ask riders whose time has come, and 30 minutes later raise the alert. The alert is tried again until
-- the push function reports that it went out (it sets late_at), so one failed attempt doesn't lose it.
create or replace function private.check_back_by() returns void language plpgsql security definer set search_path = public, private as $$
declare b record;
begin
  for b in update public.group_back_by set reminded_at = now() where reminded_at is null and back_by <= now() returning group_id, rider_id loop
    perform private.push_back_by(b.group_id, b.rider_id, 'remind');
  end loop;
  for b in update public.group_back_by set tried_at = now(), tries = tries + 1
    where late_at is null and back_by <= now() - interval '30 minutes' and (tried_at is null or tried_at < now() - interval '2 minutes')
    returning group_id, rider_id, tries loop
    perform private.push_back_by(b.group_id, b.rider_id, 'late');
    -- Notifications aren't working at all: still show it as overdue in the app.
    if b.tries >= 5 then update public.group_back_by set late_at = now() where group_id = b.group_id and rider_id = b.rider_id; end if;
  end loop;
  delete from public.group_back_by where back_by < now() - interval '3 days';
end $$;

revoke execute on function private.push_back_by(uuid, uuid, text), private.check_back_by() from public, anon, authenticated;
revoke execute on function public.set_back_by(uuid, timestamptz, double precision, double precision), public.im_back(uuid),
  public.back_by_spot(uuid, double precision, double precision), public.back_by_list(uuid) from public, anon;
grant execute on function public.set_back_by(uuid, timestamptz, double precision, double precision), public.im_back(uuid),
  public.back_by_spot(uuid, double precision, double precision), public.back_by_list(uuid) to authenticated;

-- Whose phones can get alerts, so a rider sees whether anyone would actually be told. Yes/no only, group members only.
create or replace function public.alert_ready(p_group uuid) returns setof uuid language sql stable security definer set search_path = public as $$
  select m.rider_id from public.group_members m
  where m.group_id = p_group and public.is_group_member(p_group) and exists (select 1 from public.push_subscriptions s where s.rider_id = m.rider_id)
$$;
revoke execute on function public.alert_ready(uuid) from public, anon;
grant execute on function public.alert_ready(uuid) to authenticated;

-- The clock (Supabase's pg_cron). Runs in the database, not on GitHub.
do $$ begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    execute 'create extension if not exists pg_cron';
    perform cron.schedule('traillink-back-by', '* * * * *', 'select private.check_back_by()');
    perform cron.schedule('traillink-cron-tidy', '17 9 * * *', 'delete from cron.job_run_details where end_time < now() - interval ''2 days''');
  end if;
end $$;

select case when to_regclass('cron.job') is null then 'Tables are ready, but the clock is NOT running' else 'Setup worked. The clock is running.' end as result;
