-- TrailLink: push-to-talk voice clips in the group chat. The clip goes to the private voice-clips bucket
-- (voice-clips/<group id>/<message id>), then a 'voice' message points at it (body "Voice message · 5 s", so
-- notifications read well). Current group riders can add clips; anyone who was ever in the group can play them
-- (the same people who can read the ride log).
alter table public.group_messages drop constraint if exists group_messages_kind_check;
alter table public.group_messages add constraint group_messages_kind_check check (kind in ('text', 'quick', 'location', 'help', 'helpclear', 'spotclear', 'voice'));

create or replace function public.group_of_path(path text) returns uuid language plpgsql immutable as $$
begin return split_part(path, '/', 1)::uuid; exception when others then return null; end $$;
create or replace function public.was_group_member(g uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.group_log_members where group_id = g and rider_id = auth.uid())
$$;

do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') and exists (select 1 from pg_tables where schemaname = 'storage' and tablename = 'buckets') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
      values ('voice-clips', 'voice-clips', false, 1048576, array['audio/mp4', 'audio/aac', 'audio/x-m4a', 'audio/webm', 'audio/ogg', 'audio/mpeg'])
      on conflict (id) do update set public = false, file_size_limit = 1048576, allowed_mime_types = array['audio/mp4', 'audio/aac', 'audio/x-m4a', 'audio/webm', 'audio/ogg', 'audio/mpeg'];
    execute 'drop policy if exists voice_read on storage.objects';
    execute 'drop policy if exists voice_add on storage.objects';
    execute $p$create policy voice_read on storage.objects for select to authenticated
      using (bucket_id = 'voice-clips' and public.was_group_member(public.group_of_path(name)))$p$;
    execute $p$create policy voice_add on storage.objects for insert to authenticated
      with check (bucket_id = 'voice-clips' and public.is_group_member(public.group_of_path(name)))$p$;
  end if;
end $$;
