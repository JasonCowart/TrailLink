-- TrailLink: chat notifications are off unless a member turns them on (owner's choice, 2026-12-27). SOS, "Broke down",
-- "Are you back?" and overdue alerts always come through (the push function decides). The chat itself doesn't change.
-- Safe to run more than once: only the first run resets existing members, later runs keep everyone's choice.
do $$ begin
  if (select column_default from information_schema.columns where table_schema = 'public' and table_name = 'group_members' and column_name = 'chat_alerts') = 'true' then
    alter table public.group_members alter column chat_alerts set default false;
    update public.group_members set chat_alerts = false;
  end if;
end $$;

select case when (select column_default from information_schema.columns where table_schema = 'public' and table_name = 'group_members' and column_name = 'chat_alerts') = 'false'
  then 'Setup worked. Chat notifications are off unless someone turns them on.' else 'Something is wrong: nothing changed' end as result;
