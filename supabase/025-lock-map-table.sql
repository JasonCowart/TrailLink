-- TrailLink: stop app visitors from changing spatial_ref_sys, PostGIS's list of map projections.
-- Supabase owns the table and gave anon and authenticated write access; a plain "revoke" from our side is
-- silently ignored (found 2026-12-26: a signed-out delete was still accepted). We may add a trigger, though, so
-- this one refuses any change made through the app's public API. Supabase itself can still update the table.
-- Safe to run more than once. To undo: replace the function's body with "begin return null; end".
create or replace function public.lock_map_table() returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user in ('anon', 'authenticated') then
    raise exception 'spatial_ref_sys is read-only' using errcode = '42501';
  end if;
  return null;
end $$;
revoke execute on function public.lock_map_table() from public, anon, authenticated;
do $$ begin
  if not exists (select 1 from pg_trigger where tgrelid = 'public.spatial_ref_sys'::regclass and tgname = 'lock_map_table') then
    create trigger lock_map_table before insert or update or delete or truncate on public.spatial_ref_sys
      for each statement execute function public.lock_map_table();
  end if;
end $$;
