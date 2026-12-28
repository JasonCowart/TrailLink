-- TrailLink: calling someone in your group. Safe to run more than once.
-- A phone number is optional, belongs to its rider, and shows to the rider's current group only while they allow it.
create table if not exists public.rider_phones (
  rider_id   uuid primary key references public.profiles (id) on delete cascade default auth.uid(),
  phone      text not null check (phone ~ '^\+?[0-9]{7,15}$'),
  shared     boolean not null default false,   -- "Let my group call me"
  updated_at timestamptz not null default now()
);
alter table public.rider_phones enable row level security;
revoke all on public.rider_phones from anon, authenticated;
grant select, insert, update, delete on public.rider_phones to authenticated;
-- The table itself: your own row only. Nobody can list numbers, not even people in the same group.
drop policy if exists "own phone number" on public.rider_phones;
create policy "own phone number" on public.rider_phones for all to authenticated using (rider_id = auth.uid()) with check (rider_id = auth.uid());

-- The numbers a group can call: members only, of members who allow it. Leaving the group or the switch ends it at once.
create or replace function public.group_phones(p_group uuid) returns table (rider_id uuid, phone text) language sql stable security definer set search_path = public as $$
  select p.rider_id, p.phone from public.rider_phones p
  join public.group_members m on m.rider_id = p.rider_id and m.group_id = p_group
  where p.shared and public.is_group_member(p_group)
$$;
revoke execute on function public.group_phones(uuid) from public, anon;
grant execute on function public.group_phones(uuid) to authenticated;

notify pgrst, 'reload schema';
select case when to_regprocedure('public.group_phones(uuid)') is not null and (select relrowsecurity from pg_class where oid = 'public.rider_phones'::regclass)
  then 'Setup worked. Riders can add a phone number for their group.' else 'Something is wrong: nothing changed' end as result;
