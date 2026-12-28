-- Behaviour checks for 028-quiet-chat.sql. Any failure aborts with an error.
begin;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000e1', 'ea@example.com') on conflict do nothing;
insert into profiles (id, display_name) values ('00000000-0000-0000-0000-0000000000e1', 'Quiet') on conflict do nothing;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000e1', true);
create temp table qg on commit drop as select * from create_group('Quiet ride');
do $$ begin
  if (select chat_alerts from group_members where rider_id = auth.uid()) then raise exception 'chat notifications start on'; end if;
  update group_members set chat_alerts = true where rider_id = auth.uid();
end $$;
reset role;
\i supabase/028-quiet-chat.sql
do $$ begin if not (select chat_alerts from group_members where rider_id = '00000000-0000-0000-0000-0000000000e1') then raise exception 'running it again undid a choice'; end if; end $$;
rollback;
