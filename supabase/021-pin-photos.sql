-- TrailLink: photos on shared pins. A shared pin's photos are copied to the pin-photos bucket
-- (pin-photos/<pin id>/<photo id>.jpg) and listed in shared_pins.photos. Whoever can see the pin can see its
-- photos (all riders for hazards, the group for group pins); only the pin's rider can add or remove them.
-- The rider's own copies (rider-photos) are untouched.
alter table public.shared_pins add column if not exists photos text[] not null default '{}';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'shared_pins_photos_max') then
    alter table public.shared_pins add constraint shared_pins_photos_max check (cardinality(photos) <= 8);
  end if;
end $$;
grant update (photos) on public.shared_pins to authenticated;

-- Folder name → pin id, safely (a folder that isn't a uuid is simply not visible).
create or replace function public.pin_of_path(path text) returns uuid language plpgsql immutable as $$
begin return split_part(path, '/', 1)::uuid; exception when others then return null; end $$;
create or replace function public.pin_owned(p uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.shared_pins s where s.id = p and s.rider_id = auth.uid())
$$;

do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') and exists (select 1 from pg_tables where schemaname = 'storage' and tablename = 'buckets') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
      values ('pin-photos', 'pin-photos', false, 2097152, array['image/jpeg'])
      on conflict (id) do update set public = false, file_size_limit = 2097152, allowed_mime_types = array['image/jpeg'];
    execute 'drop policy if exists pin_photos_read on storage.objects';
    execute 'drop policy if exists pin_photos_add on storage.objects';
    execute 'drop policy if exists pin_photos_remove on storage.objects';
    execute $p$create policy pin_photos_read on storage.objects for select to authenticated
      using (bucket_id = 'pin-photos' and public.pin_visible(public.pin_of_path(name)))$p$;
    execute $p$create policy pin_photos_add on storage.objects for insert to authenticated
      with check (bucket_id = 'pin-photos' and public.pin_owned(public.pin_of_path(name)))$p$;
    execute $p$create policy pin_photos_remove on storage.objects for delete to authenticated
      using (bucket_id = 'pin-photos' and public.pin_owned(public.pin_of_path(name)))$p$;
  end if;
end $$;
