-- Behaviour checks for 027-back-by.sql. Any failure aborts with an error.
begin;
create temp table sent (g uuid, r uuid, what text) on commit drop; grant all on sent to public;
create or replace function private.push_back_by(p_group uuid, p_rider uuid, p_what text) returns void language sql as $$ insert into sent values (p_group, p_rider, p_what) $$; -- undone by the rollback
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000d1', 'da@example.com'), ('00000000-0000-0000-0000-0000000000d2', 'db@example.com'), ('00000000-0000-0000-0000-0000000000d3', 'dc@example.com') on conflict do nothing;
insert into profiles (id, display_name) values ('00000000-0000-0000-0000-0000000000d1', 'Dean'), ('00000000-0000-0000-0000-0000000000d2', 'Home'), ('00000000-0000-0000-0000-0000000000d3', 'Stranger') on conflict do nothing;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000d1', true);
create temp table bg on commit drop as select * from create_group('Back by ride');
select set_back_by((select id from bg), now() + interval '3 hours', 38.5, -109.5);
-- Home follows: not riding, chat off.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000d2', true);
select join_group((select code from bg));
update group_members set watching = true, chat_alerts = false where rider_id = auth.uid();
update group_members set watching = true where rider_id = '00000000-0000-0000-0000-0000000000d1';
do $$ begin
  if (select watching from group_members where rider_id = '00000000-0000-0000-0000-0000000000d1') then raise exception 'changed someone else''s switch'; end if;
  if (select back_by from back_by_list((select id from bg))) is null then raise exception 'a follower cannot see the time'; end if;
  if (select lat from back_by_list((select id from bg))) is not null then raise exception 'the place shows before the rider is late'; end if;
  perform im_back((select id from bg)); perform back_by_spot((select id from bg), 1, 1);
  if not exists (select 1 from back_by_list((select id from bg))) then raise exception 'someone else checked the rider in'; end if;
  if exists (select 1 from alert_ready((select id from bg))) then raise exception 'nobody has notifications yet'; end if;
  insert into push_subscriptions (endpoint, p256dh, auth) values ('https://push.example/d2', 'x', 'y');
  if (select array_agg(x) from alert_ready((select id from bg)) x) <> array[auth.uid()] then raise exception 'alert_ready is wrong'; end if;
  begin perform 1 from group_back_by; raise exception 'the table can be read directly'; exception when insufficient_privilege then null; end;
  begin perform private.check_back_by(); raise exception 'a rider can run the clock'; exception when insufficient_privilege then null; end;
end $$;
-- An outsider sees and sets nothing.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000d3', true);
do $$ begin
  if exists (select 1 from alert_ready((select id from bg))) then raise exception 'an outsider sees who has notifications'; end if;
  if exists (select 1 from back_by_list((select id from bg))) then raise exception 'an outsider sees the times'; end if;
  begin perform set_back_by((select id from bg), now() + interval '1 hour'); raise exception 'an outsider set a time'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000d1', true);
do $$ begin begin perform set_back_by((select id from bg), now() - interval '2 hours'); raise exception 'accepted a time in the past'; exception when invalid_parameter_value then null; end; end $$;
reset role;
-- The clock: nothing early, one question on time, the alert at 30 minutes, tried again until it went out.
do $$ declare g uuid := (select id from bg); begin
  perform private.check_back_by(); if exists (select 1 from sent) then raise exception 'too early'; end if;
  update group_back_by set back_by = now() - interval '1 minute'; perform private.check_back_by(); perform private.check_back_by();
  if (select string_agg(what, ',') from sent) <> 'remind' then raise exception 'reminder: %', (select string_agg(what, ',') from sent); end if;
  update group_back_by set back_by = now() - interval '31 minutes'; perform private.check_back_by(); perform private.check_back_by();
  if (select count(*) from sent where what = 'late') <> 1 then raise exception 'alert not sent once'; end if;
  update group_back_by set tried_at = now() - interval '3 minutes'; perform private.check_back_by();
  if (select count(*) from sent where what = 'late') <> 2 then raise exception 'a failed alert is not tried again'; end if;
  update group_back_by set late_at = now(), told = 1, tried_at = now() - interval '9 minutes'; perform private.check_back_by();
  if (select count(*) from sent where what = 'late') <> 2 then raise exception 'alerted again after it went out'; end if;
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000d2', true);
do $$ begin if (select lat from back_by_list((select id from bg)) where late) is distinct from 38.5 then raise exception 'a late rider''s last place is hidden'; end if; end $$;
-- A later time after the alert, then late again, then back.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000d1', true);
select set_back_by((select id from bg), now() + interval '1 hour');
do $$ begin
  if (select late from back_by_list((select id from bg))) then raise exception 'still late after a new time'; end if;
  if (select lat from back_by_list((select id from bg))) <> 38.5 then raise exception 'a new time lost the last place'; end if;
end $$;
reset role; update group_back_by set late_at = now(); set local role authenticated;
select im_back((select id from bg)); select im_back((select id from bg));
do $$ begin
  if exists (select 1 from back_by_list((select id from bg))) then raise exception 'still listed after I''m back'; end if;
  if (select string_agg(what, ',') from sent where what in ('later', 'back')) <> 'later,back' then raise exception 'all-clear wrong: %', (select string_agg(what, ',') from sent); end if;
end $$;
reset role; set local role anon;
do $$ begin begin perform back_by_list(gen_random_uuid()); perform alert_ready(gen_random_uuid()); raise exception 'signed-out visitors can ask'; exception when insufficient_privilege then null; end; end $$;
rollback;
