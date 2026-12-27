-- TrailLink: tidy up after Supabase's Security Advisor. Changes permissions and settings only, no rider data.
-- Safe to run more than once. (Re-running an older file that re-creates one of these functions resets its
-- search_path setting, so run this one last.)

-- 1. Pin down where these functions look things up ("Function Search Path Mutable").
--    Their code already spells out every table as public.<name>, so an empty path is enough.
alter function public.count_confirmations() set search_path = '';
alter function public.rider_items_stamp()   set search_path = '';
alter function public.pin_of_path(text)     set search_path = '';
alter function public.group_of_path(text)   set search_path = '';
alter function public.keepalive()           set search_path = '';

-- 2. Functions only the database itself runs (triggers, and the check inside the admin tools): nobody calls
--    them directly. Triggers keep working: they don't need the rider to have permission on the function.
--    Supabase grants anon and authenticated by name, so taking it from "public" alone would not be enough.
revoke execute on function
  public.count_confirmations(), public.rider_items_stamp(), public.apply_hazard_vote(),
  public.clear_position_when_not_sharing(), public.log_group_member(), public.notify_group_message(),
  public.admin_check()
  from public, anon, authenticated;

-- 3. Used by the access rules for signed-in riders: they need them, signed-out visitors don't.
revoke execute on function public.is_admin(), public.pin_owned(uuid) from public, anon;
grant  execute on function public.is_admin(), public.pin_owned(uuid) to authenticated;

-- Left on purpose (the Advisor keeps listing these):
--  * trail_speed_stats runs as its owner so it can pool everyone's speeds without showing any one rider's rows.
--  * invites has no access rules because nobody may read it directly; only the admin tools do.
--  * is_admin, is_group_member, is_sharing, was_group_member, pin_visible, pin_owned, create_group, join_group,
--    leave_group and the admin_* tools: signed-in riders need them, and each checks who is asking.
--  * spatial_ref_sys, st_estimatedextent, postgis and pg_net belong to Supabase's extensions, not to us.
