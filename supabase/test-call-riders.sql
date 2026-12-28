-- Behaviour checks for 029-call-riders.sql. Any failure aborts with an error.
begin;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000e1', 'ea@example.com'), ('00000000-0000-0000-0000-0000000000e2', 'eb@example.com'), ('00000000-0000-0000-0000-0000000000e3', 'ec@example.com') on conflict do nothing;
insert into profiles (id, display_name) values ('00000000-0000-0000-0000-0000000000e1', 'Dean'), ('00000000-0000-0000-0000-0000000000e2', 'Kim'), ('00000000-0000-0000-0000-0000000000e3', 'Stranger') on conflict do nothing;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000e1', true);
create temp table cg on commit drop as select * from create_group('Call ride');
insert into rider_phones (phone) values ('5125550100');
do $$ begin
  if (select shared from rider_phones) then raise exception 'a new number is shared without asking'; end if;
  begin insert into rider_phones (rider_id, phone) values ('00000000-0000-0000-0000-0000000000e2', '5125550199'); raise exception 'added a number for someone else'; exception when insufficient_privilege then null; end;
  begin update rider_phones set phone = 'call me'; raise exception 'accepted something that is not a number'; exception when check_violation then null; end;
end $$;
-- Kim, in the same group: nothing until Dean allows it, and never the table itself.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000e2', true);
select join_group((select code from cg));
do $$ begin if exists (select 1 from group_phones((select id from cg))) then raise exception 'shows a number that is not shared'; end if; end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000e1', true);
update rider_phones set shared = true;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000e2', true);
do $$ begin
  if (select phone from group_phones((select id from cg))) is distinct from '5125550100' then raise exception 'the group cannot call'; end if;
  if exists (select 1 from rider_phones) then raise exception 'numbers can be read straight from the table'; end if;
  update rider_phones set phone = '5125550111'; delete from rider_phones;
  if (select phone from group_phones((select id from cg))) is distinct from '5125550100' then raise exception 'changed someone else''s number'; end if;
end $$;
-- An outsider gets nothing, also with the group's id.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000e3', true);
do $$ begin if exists (select 1 from group_phones((select id from cg))) then raise exception 'an outsider sees numbers'; end if; end $$;
reset role; set local role anon;
do $$ begin
  begin perform group_phones((select '00000000-0000-0000-0000-0000000000e1'::uuid)); raise exception 'signed-out people can ask'; exception when insufficient_privilege then null; end;
  begin perform 1 from rider_phones; raise exception 'signed-out people can read the table'; exception when insufficient_privilege then null; end;
end $$;
reset role; set local role authenticated;
-- Dean leaves: his number is gone for the group. Kim keeps the group.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000e1', true);
select leave_group((select id from cg));
do $$ begin if exists (select 1 from group_phones((select id from cg))) then raise exception 'someone who left can still ask'; end if; end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000e2', true);
do $$ begin if exists (select 1 from group_phones((select id from cg))) then raise exception 'the number stays after leaving'; end if; end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000e1', true);
delete from rider_phones;
do $$ begin if exists (select 1 from rider_phones) then raise exception 'cannot remove my own number'; end if; end $$;
rollback;
