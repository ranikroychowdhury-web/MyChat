-- ============================================================================
-- MyChat — Profile Background / Banner Customization + Storage Policy
-- ============================================================================

-- 1. Add banner_url and set banner_color default on public.profiles
alter table public.profiles
  add column if not exists banner_url text;

alter table public.profiles
  alter column banner_color set default '#5865F2';

-- 2. Allow authenticated users to upload/update/delete under `banners/{userId}/...`
--    in the public `avatars` bucket alongside `{userId}/...` and `servers/{serverId}/...`
drop policy if exists "Users can upload their own avatar" on storage.objects;
create policy "Users can upload their own avatar"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'avatars'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or (
        (storage.foldername(name))[1] = 'banners'
        and (storage.foldername(name))[2] = (select auth.uid())::text
      )
      or (
        (storage.foldername(name))[1] = 'servers'
        and private.has_server_role(private.try_uuid((storage.foldername(name))[2]), array['Owner'])
      )
    )
  );

drop policy if exists "Users can update their own avatar" on storage.objects;
create policy "Users can update their own avatar"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'avatars'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or (
        (storage.foldername(name))[1] = 'banners'
        and (storage.foldername(name))[2] = (select auth.uid())::text
      )
      or (
        (storage.foldername(name))[1] = 'servers'
        and private.has_server_role(private.try_uuid((storage.foldername(name))[2]), array['Owner'])
      )
    )
  )
  with check (
    bucket_id = 'avatars'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or (
        (storage.foldername(name))[1] = 'banners'
        and (storage.foldername(name))[2] = (select auth.uid())::text
      )
      or (
        (storage.foldername(name))[1] = 'servers'
        and private.has_server_role(private.try_uuid((storage.foldername(name))[2]), array['Owner'])
      )
    )
  );

drop policy if exists "Users can delete their own avatar" on storage.objects;
create policy "Users can delete their own avatar"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'avatars'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or (
        (storage.foldername(name))[1] = 'banners'
        and (storage.foldername(name))[2] = (select auth.uid())::text
      )
      or (
        (storage.foldername(name))[1] = 'servers'
        and private.has_server_role(private.try_uuid((storage.foldername(name))[2]), array['Owner'])
      )
    )
  );
