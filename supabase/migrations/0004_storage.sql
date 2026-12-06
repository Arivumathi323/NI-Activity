-- Private bucket for profile photos. Faces are biometric-adjacent: strictest handling.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('profile-photos', 'profile-photos', false, 1048576, array['image/jpeg', 'image/webp'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- anon: INSERT only, only into pending/<uuid>.jpg. No select/update/delete,
-- so the public key can never list or download photos.
drop policy if exists "nis anon upload pending photo" on storage.objects;
create policy "nis anon upload pending photo" on storage.objects
  for insert to anon
  with check (
    bucket_id = 'profile-photos'
    and name ~ '^pending/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$'
  );

-- owners (with TOTP): read, so the dashboard can create 5-minute signed URLs
drop policy if exists "nis owners read photos" on storage.objects;
create policy "nis owners read photos" on storage.objects
  for select to authenticated
  using (bucket_id = 'profile-photos' and public.is_owner());

-- owners may delete only orphaned uploads older than 24 h (cleanup), never a linked photo
drop policy if exists "nis owners delete orphan photos" on storage.objects;
create policy "nis owners delete orphan photos" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'profile-photos'
    and public.is_owner()
    and name like 'pending/%'
    and created_at < now() - interval '24 hours'
    and not exists (select 1 from public.registrations r where r.photo_path = objects.name)
  );

-- Cleanup, run on demand: lists pending/ objects older than 24 h that no registration
-- references. The dashboard's "Clean up photos" button deletes them through the
-- Storage API (direct DELETE on storage.objects would leave the files behind).
create or replace function public.orphan_photo_paths()
returns setof text
language plpgsql stable security invoker set search_path = '' as $$
begin
  if not public.is_owner() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
    select o.name from storage.objects o
    where o.bucket_id = 'profile-photos'
      and o.name like 'pending/%'
      and o.created_at < now() - interval '24 hours'
      and not exists (select 1 from public.registrations r where r.photo_path = o.name)
    order by o.created_at
    limit 1000;
end $$;

revoke all on function public.orphan_photo_paths() from public, anon;
grant execute on function public.orphan_photo_paths() to authenticated;
