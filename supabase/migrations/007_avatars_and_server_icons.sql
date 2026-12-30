-- ============================================================================
-- MyChat — Stage 7: Public Avatars Bucket & Custom Server Icons
-- ============================================================================

-- 1. Add icon_url column to public.servers
alter table public.servers
  add column if not exists icon_url text;

-- 2. Create public `avatars` storage bucket (5 MB limit, JPG/PNG/WebP)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'avatars',
  'avatars',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set
  public = true,
  file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

-- 3. Storage RLS policies on `avatars`
drop policy if exists "Anyone can view public avatars" on storage.objects;
create policy "Anyone can view public avatars"
  on storage.objects
  for select
  to public
  using (bucket_id = 'avatars');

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
        (storage.foldername(name))[1] = 'servers'
        and private.has_server_role(private.try_uuid((storage.foldername(name))[2]), array['Owner'])
      )
    )
  );
