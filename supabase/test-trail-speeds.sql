-- Behaviour checks for 020-trail-speeds.sql. Any failure aborts with an error.
set role authenticated;
-- Jason (a): two rides on the trail; Kim (b): one ride. Each sees only their own rows.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
insert into trail_speeds (ride_id, tid, fwd, meters, secs, rode_at) values ('r1', 'USFS:1:9', true, 2000, 400, now()), ('r2', 'USFS:1:9', false, 1000, 300, now());
do $$ begin
  begin
    insert into trail_speeds (rider_id, ride_id, tid, fwd, meters, secs, rode_at) values ('00000000-0000-0000-0000-00000000000b', 'x', 'USFS:1:9', true, 100, 10, now());
    raise exception 'added a speed row for someone else';
  exception when insufficient_privilege then null; end;
  if (select count(*) from trail_speed_stats where tid = 'USFS:1:9') <> 0 then raise exception 'stats shown with only one rider'; end if;
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
insert into trail_speeds (ride_id, tid, fwd, meters, secs, rode_at) values ('k1', 'USFS:1:9', true, 3000, 500, now());
do $$ begin
  if (select count(*) from trail_speeds) <> 1 then raise exception 'riders can see other riders'' speed rows'; end if;
  if (select riders from trail_speed_stats where tid = 'USFS:1:9') <> 2 then raise exception 'pooled stats missing at 3 rides, 2 riders'; end if;
  if abs((select mps from trail_speed_stats where tid = 'USFS:1:9') - 5) > 0.01 then raise exception 'median speed wrong'; end if;
  if (select mps_rev from trail_speed_stats where tid = 'USFS:1:9') is null then raise exception 'per-direction speed missing'; end if;
end $$;
-- Kim deletes her ride's rows; Jason's stay.
delete from trail_speeds where ride_id = 'k1';
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
delete from trail_speeds where ride_id = 'k1'; -- not his: nothing happens
do $$ begin
  if (select count(*) from trail_speeds) <> 2 then raise exception 'own rows changed by someone else'; end if;
  if (select count(*) from trail_speed_stats where tid = 'USFS:1:9') <> 0 then raise exception 'stats still shown after a rider left'; end if;
end $$;
reset role;
set role anon;
do $$ begin
  begin perform 1 from trail_speed_stats limit 1; raise exception 'anon could read trail speeds'; exception when insufficient_privilege then null; end;
end $$;
reset role;
select 'ALL TRAIL SPEED CHECKS PASSED' as result;
