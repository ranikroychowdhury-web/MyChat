-- ============================================================================
-- MyChat — Pinned Messages support on messages & dm_messages
-- ============================================================================

alter table public.messages
  add column if not exists is_pinned boolean not null default false;

alter table public.dm_messages
  add column if not exists is_pinned boolean not null default false;

-- Allow server Owners/Admins/Moderators to pin/unpin any message in channels they manage
drop policy if exists "Server staff can pin or update channel messages" on public.messages;
create policy "Server staff can pin or update channel messages"
  on public.messages
  for update
  to authenticated
  using (
    exists (
      select 1
      from public.channels c
      where c.id = channel_id
        and private.has_server_role(c.server_id, array['Owner', 'Admin', 'Moderator'])
    )
  )
  with check (
    exists (
      select 1
      from public.channels c
      where c.id = channel_id
        and private.has_server_role(c.server_id, array['Owner', 'Admin', 'Moderator'])
    )
  );
