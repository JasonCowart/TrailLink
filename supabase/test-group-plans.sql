-- Ride plans shared with a group: members see them, outsiders don't, and only the rider who shared one can change it.
begin;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a1', 'pa@example.com'), ('00000000-0000-0000-0000-0000000000a2', 'pb@example.com'), ('00000000-0000-0000-0000-0000000000a3', 'pc@example.com') on conflict do nothing;
insert into profiles (id, display_name) values ('00000000-0000-0000-0000-0000000000a1', 'Ann'), ('00000000-0000-0000-0000-0000000000a2', 'Bob'), ('00000000-0000-0000-0000-0000000000a3', 'Cat') on conflict do nothing;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', true);
create temp table pg on commit drop as select * from create_group('Plan ride');
insert into group_plans (id, group_id, name, data) values ('00000000-0000-0000-0000-0000000000f1', (select id from pg), 'Ridge loop', '{"legs":[]}');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a2', true);
select join_group((select code from pg));
do $$ begin
  if (select count(*) from group_plans) <> 1 then raise exception 'a member cannot see the plan'; end if;
  update group_plans set name = 'Hacked'; delete from group_plans;
  if (select name from group_plans) is distinct from 'Ridge loop' then raise exception 'someone else changed the plan'; end if;
  begin insert into group_plans (id, group_id, rider_id, name, data) values (gen_random_uuid(), (select id from pg), '00000000-0000-0000-0000-0000000000a1', 'x', '{}'); raise exception 'shared as someone else';
  exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a3', true);
do $$ begin
  if (select count(*) from group_plans) <> 0 then raise exception 'an outsider can see the plan'; end if;
  begin insert into group_plans (id, group_id, name, data) values (gen_random_uuid(), (select id from pg), 'x', '{}'); raise exception 'an outsider shared a plan';
  exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', true);
update group_plans set name = 'Ridge loop v2';
do $$ begin if (select name from group_plans) <> 'Ridge loop v2' then raise exception 'cannot change my own plan'; end if; end $$;
reset role; set local role anon;
do $$ begin begin perform 1 from group_plans; raise exception 'signed-out visitors can read plans'; exception when insufficient_privilege then null; end; end $$;
rollback;
