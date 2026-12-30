-- ============================================================================
-- MyChat — Stage 5: Friends, Requests, Blocking & Private Direct Messages
-- ============================================================================

-- 1. Friendships table (canonical pair: user_low < user_high)
create table if not exists public.friendships (
  id uuid primary key default gen_random_uuid(),
  user_low uuid not null references public.profiles(id) on delete cascade,
  user_high uuid not null references public.profiles(id) on delete cascade,
  requester_id uuid not null references public.profiles(id) on delete cascade,
  status text not null check (status in ('pending', 'accepted', 'blocked')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint friendships_distinct_users check (user_low < user_high),
  constraint friendships_unique_pair unique (user_low, user_high)
);

-- 2. Direct Message Threads table (canonical pair: user_low < user_high)
create table if not exists public.dm_threads (
  id uuid primary key default gen_random_uuid(),
  user_low uuid not null references public.profiles(id) on delete cascade,
  user_high uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint dm_threads_distinct_users check (user_low < user_high),
  constraint dm_threads_unique_pair unique (user_low, user_high)
);

-- 3. Direct Messages & Reactions tables
create table if not exists public.dm_messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.dm_threads(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  content text not null default '',
  reply_to_id uuid references public.dm_messages(id) on delete set null,
  attachments jsonb not null default '[]'::jsonb,
  edited_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.dm_message_reactions (
  message_id uuid not null references public.dm_messages(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  emoji text not null check (char_length(emoji) between 1 and 16),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id, emoji)
);

-- 4. Indexes
create index if not exists idx_friendships_user_low on public.friendships(user_low);
create index if not exists idx_friendships_user_high on public.friendships(user_high);
create index if not exists idx_friendships_requester on public.friendships(requester_id);
create index if not exists idx_dm_threads_user_low on public.dm_threads(user_low);
create index if not exists idx_dm_threads_user_high on public.dm_threads(user_high);
create index if not exists idx_dm_messages_thread_created on public.dm_messages(thread_id, created_at asc);
create index if not exists idx_dm_messages_author on public.dm_messages(author_id);
create index if not exists idx_dm_messages_reply_to on public.dm_messages(reply_to_id);
create index if not exists idx_dm_reactions_message on public.dm_message_reactions(message_id);
create index if not exists idx_dm_reactions_user on public.dm_message_reactions(user_id);

-- 5. Grants
grant select, insert, update, delete on public.friendships to authenticated;
grant select, insert, update, delete on public.dm_threads to authenticated;
grant select, insert, update, delete on public.dm_messages to authenticated;
grant select, insert, delete on public.dm_message_reactions to authenticated;

-- 6. Private helper functions
create or replace function private.is_blocked_between(p_user_a uuid, p_user_b uuid)
returns boolean
language sql
stable
security definer
set search_path = public, private
as $$
  select exists (
    select 1
    from public.friendships f
    where f.user_low = least(p_user_a, p_user_b)
      and f.user_high = greatest(p_user_a, p_user_b)
      and f.status = 'blocked'
  );
$$;

create or replace function private.can_access_dm_thread(p_thread_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, private
as $$
  select exists (
    select 1
    from public.dm_threads t
    where t.id = p_thread_id
      and ((select auth.uid()) = t.user_low or (select auth.uid()) = t.user_high)
  );
$$;

create or replace function private.can_send_in_dm_thread(p_thread_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, private
as $$
  select exists (
    select 1
    from public.dm_threads t
    where t.id = p_thread_id
      and ((select auth.uid()) = t.user_low or (select auth.uid()) = t.user_high)
      and not private.is_blocked_between(t.user_low, t.user_high)
  );
$$;

revoke all on function private.is_blocked_between(uuid, uuid) from public, anon;
revoke all on function private.can_access_dm_thread(uuid) from public, anon;
revoke all on function private.can_send_in_dm_thread(uuid) from public, anon;
grant execute on function private.is_blocked_between(uuid, uuid) to authenticated;
grant execute on function private.can_access_dm_thread(uuid) to authenticated;
grant execute on function private.can_send_in_dm_thread(uuid) to authenticated;

-- 7. Enable Row Level Security
alter table public.friendships enable row level security;
alter table public.dm_threads enable row level security;
alter table public.dm_messages enable row level security;
alter table public.dm_message_reactions enable row level security;

-- Friendships RLS
drop policy if exists "Users can view their own friendships" on public.friendships;
create policy "Users can view their own friendships"
  on public.friendships
  for select
  to authenticated
  using ((select auth.uid()) = user_low or (select auth.uid()) = user_high);

drop policy if exists "Users can create friend requests or blocks" on public.friendships;
create policy "Users can create friend requests or blocks"
  on public.friendships
  for insert
  to authenticated
  with check (
    requester_id = (select auth.uid())
    and ((select auth.uid()) = user_low or (select auth.uid()) = user_high)
    and status in ('pending', 'blocked')
  );

drop policy if exists "Users can accept requests or block users" on public.friendships;
create policy "Users can accept requests or block users"
  on public.friendships
  for update
  to authenticated
  using (
    ((select auth.uid()) = user_low or (select auth.uid()) = user_high)
    and (status <> 'blocked' or requester_id = (select auth.uid()))
  )
  with check (
    ((select auth.uid()) = user_low or (select auth.uid()) = user_high)
    and (
      (status = 'accepted' and requester_id <> (select auth.uid()))
      or (status = 'blocked' and requester_id = (select auth.uid()))
    )
  );

drop policy if exists "Users can remove friendships or unblock their own blocks" on public.friendships;
create policy "Users can remove friendships or unblock their own blocks"
  on public.friendships
  for delete
  to authenticated
  using (
    ((select auth.uid()) = user_low or (select auth.uid()) = user_high)
    and (status <> 'blocked' or requester_id = (select auth.uid()))
  );

-- DM Threads RLS
drop policy if exists "Participants can view DM threads" on public.dm_threads;
create policy "Participants can view DM threads"
  on public.dm_threads
  for select
  to authenticated
  using ((select auth.uid()) = user_low or (select auth.uid()) = user_high);

drop policy if exists "Users can create DM threads when not blocked" on public.dm_threads;
create policy "Users can create DM threads when not blocked"
  on public.dm_threads
  for insert
  to authenticated
  with check (
    ((select auth.uid()) = user_low or (select auth.uid()) = user_high)
    and not private.is_blocked_between(user_low, user_high)
  );

drop policy if exists "Participants can touch DM thread timestamp" on public.dm_threads;
create policy "Participants can touch DM thread timestamp"
  on public.dm_threads
  for update
  to authenticated
  using ((select auth.uid()) = user_low or (select auth.uid()) = user_high)
  with check ((select auth.uid()) = user_low or (select auth.uid()) = user_high);

-- DM Messages RLS
drop policy if exists "Participants can read DM messages" on public.dm_messages;
create policy "Participants can read DM messages"
  on public.dm_messages
  for select
  to authenticated
  using (private.can_access_dm_thread(thread_id));

drop policy if exists "Participants can send DM messages when not blocked" on public.dm_messages;
create policy "Participants can send DM messages when not blocked"
  on public.dm_messages
  for insert
  to authenticated
  with check (
    author_id = (select auth.uid())
    and private.can_send_in_dm_thread(thread_id)
  );

drop policy if exists "Authors can edit their own DM messages" on public.dm_messages;
create policy "Authors can edit their own DM messages"
  on public.dm_messages
  for update
  to authenticated
  using (
    author_id = (select auth.uid())
    and private.can_access_dm_thread(thread_id)
  )
  with check (
    author_id = (select auth.uid())
    and private.can_access_dm_thread(thread_id)
  );

drop policy if exists "Authors can delete their own DM messages" on public.dm_messages;
create policy "Authors can delete their own DM messages"
  on public.dm_messages
  for delete
  to authenticated
  using (
    author_id = (select auth.uid())
    and private.can_access_dm_thread(thread_id)
  );

-- DM Message Reactions RLS
drop policy if exists "Participants can view DM reactions" on public.dm_message_reactions;
create policy "Participants can view DM reactions"
  on public.dm_message_reactions
  for select
  to authenticated
  using (
    exists (
      select 1 from public.dm_messages m
      where m.id = message_id
        and private.can_access_dm_thread(m.thread_id)
    )
  );

drop policy if exists "Participants can add DM reactions" on public.dm_message_reactions;
create policy "Participants can add DM reactions"
  on public.dm_message_reactions
  for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.dm_messages m
      where m.id = message_id
        and private.can_send_in_dm_thread(m.thread_id)
    )
  );

drop policy if exists "Users can remove their own DM reactions" on public.dm_message_reactions;
create policy "Users can remove their own DM reactions"
  on public.dm_message_reactions
  for delete
  to authenticated
  using (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.dm_messages m
      where m.id = message_id
        and private.can_access_dm_thread(m.thread_id)
    )
  );

-- 8. Extend Storage policies on chat-attachments to also support DM threads
drop policy if exists "Channel members can view attachments" on storage.objects;
create policy "Channel members can view attachments"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'chat-attachments'
    and (
      private.can_access_channel(private.try_uuid((storage.foldername(name))[1]))
      or private.can_access_dm_thread(private.try_uuid((storage.foldername(name))[1]))
    )
  );

drop policy if exists "Channel members can upload attachments" on storage.objects;
create policy "Channel members can upload attachments"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'chat-attachments'
    and (storage.foldername(name))[2] = (select auth.uid())::text
    and (
      private.can_access_channel(private.try_uuid((storage.foldername(name))[1]))
      or private.can_send_in_dm_thread(private.try_uuid((storage.foldername(name))[1]))
    )
  );

drop policy if exists "Uploaders can update their attachments" on storage.objects;
create policy "Uploaders can update their attachments"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'chat-attachments'
    and (storage.foldername(name))[2] = (select auth.uid())::text
    and (
      private.can_access_channel(private.try_uuid((storage.foldername(name))[1]))
      or private.can_send_in_dm_thread(private.try_uuid((storage.foldername(name))[1]))
    )
  )
  with check (
    bucket_id = 'chat-attachments'
    and (storage.foldername(name))[2] = (select auth.uid())::text
    and (
      private.can_access_channel(private.try_uuid((storage.foldername(name))[1]))
      or private.can_send_in_dm_thread(private.try_uuid((storage.foldername(name))[1]))
    )
  );

-- 9. Updated_at triggers
drop trigger if exists friendships_set_updated_at on public.friendships;
create trigger friendships_set_updated_at
  before update on public.friendships
  for each row
  execute function public.set_updated_at();

drop trigger if exists dm_threads_set_updated_at on public.dm_threads;
create trigger dm_threads_set_updated_at
  before update on public.dm_threads
  for each row
  execute function public.set_updated_at();

-- 10. Enable Supabase Realtime
alter table public.friendships replica identity full;
alter table public.dm_threads replica identity full;
alter table public.dm_messages replica identity full;
alter table public.dm_message_reactions replica identity full;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'friendships'
  ) then
    alter publication supabase_realtime add table public.friendships;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'dm_threads'
  ) then
    alter publication supabase_realtime add table public.dm_threads;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'dm_messages'
  ) then
    alter publication supabase_realtime add table public.dm_messages;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'dm_message_reactions'
  ) then
    alter publication supabase_realtime add table public.dm_message_reactions;
  end if;
end $$;
