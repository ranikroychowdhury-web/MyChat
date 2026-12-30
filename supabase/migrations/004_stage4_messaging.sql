-- ============================================================================
-- MyChat — Stage 4: Real-time Messaging, Reactions, Replies & File Storage
-- ============================================================================

-- Safe UUID parser for storage folder RLS checks
create or replace function private.try_uuid(p_text text)
returns uuid
language plpgsql
immutable
set search_path = public, private
as $$
begin
  return p_text::uuid;
exception when others then
  return null;
end;
$$;

revoke all on function private.try_uuid(text) from public, anon;
grant execute on function private.try_uuid(text) to authenticated;

-- 1. Messages table
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  channel_id uuid not null references public.channels(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  content text not null default '',
  reply_to_id uuid references public.messages(id) on delete set null,
  attachments jsonb not null default '[]'::jsonb,
  edited_at timestamptz,
  created_at timestamptz not null default now()
);

-- 2. Message Reactions table
create table if not exists public.message_reactions (
  message_id uuid not null references public.messages(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  emoji text not null check (char_length(emoji) between 1 and 16),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id, emoji)
);

-- 3. Indexes
create index if not exists idx_messages_channel_created on public.messages(channel_id, created_at asc);
create index if not exists idx_messages_author_id on public.messages(author_id);
create index if not exists idx_messages_reply_to_id on public.messages(reply_to_id);
create index if not exists idx_message_reactions_message_id on public.message_reactions(message_id);
create index if not exists idx_message_reactions_user_id on public.message_reactions(user_id);

-- 4. Grants
grant select, insert, update, delete on public.messages to authenticated;
grant select, insert, delete on public.message_reactions to authenticated;

-- 5. Enable Row Level Security
alter table public.messages enable row level security;
alter table public.message_reactions enable row level security;

-- Messages RLS policies
drop policy if exists "Channel members can read messages" on public.messages;
create policy "Channel members can read messages"
  on public.messages
  for select
  to authenticated
  using (private.can_access_channel(channel_id));

drop policy if exists "Channel members can send messages" on public.messages;
create policy "Channel members can send messages"
  on public.messages
  for insert
  to authenticated
  with check (
    author_id = (select auth.uid())
    and private.can_access_channel(channel_id)
  );

drop policy if exists "Authors can edit their own messages" on public.messages;
create policy "Authors can edit their own messages"
  on public.messages
  for update
  to authenticated
  using (
    author_id = (select auth.uid())
    and private.can_access_channel(channel_id)
  )
  with check (
    author_id = (select auth.uid())
    and private.can_access_channel(channel_id)
  );

drop policy if exists "Authors or server staff can delete messages" on public.messages;
create policy "Authors or server staff can delete messages"
  on public.messages
  for delete
  to authenticated
  using (
    (
      author_id = (select auth.uid())
      and private.can_access_channel(channel_id)
    )
    or exists (
      select 1
      from public.channels c
      where c.id = channel_id
        and private.has_server_role(c.server_id, array['Owner', 'Admin', 'Moderator'])
    )
  );

-- Message Reactions RLS policies
drop policy if exists "Channel members can view reactions" on public.message_reactions;
create policy "Channel members can view reactions"
  on public.message_reactions
  for select
  to authenticated
  using (
    exists (
      select 1 from public.messages m
      where m.id = message_id
        and private.can_access_channel(m.channel_id)
    )
  );

drop policy if exists "Channel members can add reactions" on public.message_reactions;
create policy "Channel members can add reactions"
  on public.message_reactions
  for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.messages m
      where m.id = message_id
        and private.can_access_channel(m.channel_id)
    )
  );

drop policy if exists "Users can remove their own reactions" on public.message_reactions;
create policy "Users can remove their own reactions"
  on public.message_reactions
  for delete
  to authenticated
  using (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.messages m
      where m.id = message_id
        and private.can_access_channel(m.channel_id)
    )
  );

-- 6. Enable Supabase Realtime on messages and reactions
alter table public.messages replica identity full;
alter table public.message_reactions replica identity full;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'messages'
  ) then
    alter publication supabase_realtime add table public.messages;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'message_reactions'
  ) then
    alter publication supabase_realtime add table public.message_reactions;
  end if;
end $$;

-- 7. Private Storage bucket for channel file & image sharing (10 MB max per file)
insert into storage.buckets (id, name, public, file_size_limit)
values ('chat-attachments', 'chat-attachments', false, 10485760)
on conflict (id) do nothing;

-- Storage RLS policies (path: <channel_id>/<user_id>/<filename>)
drop policy if exists "Channel members can view attachments" on storage.objects;
create policy "Channel members can view attachments"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'chat-attachments'
    and private.can_access_channel(private.try_uuid((storage.foldername(name))[1]))
  );

drop policy if exists "Channel members can upload attachments" on storage.objects;
create policy "Channel members can upload attachments"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'chat-attachments'
    and (storage.foldername(name))[2] = (select auth.uid())::text
    and private.can_access_channel(private.try_uuid((storage.foldername(name))[1]))
  );

drop policy if exists "Uploaders can update their attachments" on storage.objects;
create policy "Uploaders can update their attachments"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'chat-attachments'
    and (storage.foldername(name))[2] = (select auth.uid())::text
    and private.can_access_channel(private.try_uuid((storage.foldername(name))[1]))
  )
  with check (
    bucket_id = 'chat-attachments'
    and (storage.foldername(name))[2] = (select auth.uid())::text
    and private.can_access_channel(private.try_uuid((storage.foldername(name))[1]))
  );

drop policy if exists "Uploaders can delete their attachments" on storage.objects;
create policy "Uploaders can delete their attachments"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'chat-attachments'
    and (storage.foldername(name))[2] = (select auth.uid())::text
  );
