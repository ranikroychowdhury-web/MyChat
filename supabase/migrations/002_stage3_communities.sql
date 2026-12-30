-- ============================================================================
-- MyChat — Stage 3: Communities (Servers, Channels, Private Channels & Roles)
-- ============================================================================

-- Non-exposed schema for RLS security-definer membership helpers (prevents RLS recursion)
create schema if not exists private;
grant usage on schema private to authenticated;

-- 1. Servers table
create table if not exists public.servers (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 2 and 60),
  short_name text not null,
  description text not null default '',
  icon_color text not null default 'from-violet-600 to-indigo-600',
  invite_code text unique not null,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Server Members table (with role-based permissions)
create table if not exists public.server_members (
  server_id uuid not null references public.servers(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'Member' check (role in ('Owner', 'Admin', 'Moderator', 'Member')),
  joined_at timestamptz not null default now(),
  primary key (server_id, user_id)
);

-- 3. Channels table (text, voice, public, private)
create table if not exists public.channels (
  id uuid primary key default gen_random_uuid(),
  server_id uuid not null references public.servers(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 50),
  category text not null default 'Text Channels',
  type text not null default 'text' check (type in ('text', 'voice')),
  is_private boolean not null default false,
  topic text not null default '',
  position integer not null default 0,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 4. Private Channel Members table (explicit user allowlist for private channels)
create table if not exists public.channel_members (
  channel_id uuid not null references public.channels(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (channel_id, user_id)
);

-- 5. Indexes for foreign keys & fast lookups
create index if not exists idx_servers_owner_id on public.servers(owner_id);
create index if not exists idx_servers_invite_upper on public.servers(upper(invite_code));
create index if not exists idx_server_members_user_id on public.server_members(user_id);
create index if not exists idx_server_members_server_role on public.server_members(server_id, role);
create index if not exists idx_channels_server_id on public.channels(server_id, position, created_at);
create index if not exists idx_channels_created_by on public.channels(created_by);
create index if not exists idx_channel_members_user_id on public.channel_members(user_id);

-- 6. Grants for authenticated Data API access (guarded by RLS below)
grant select, insert, update, delete on public.servers to authenticated;
grant select, insert, update, delete on public.server_members to authenticated;
grant select, insert, update, delete on public.channels to authenticated;
grant select, insert, update, delete on public.channel_members to authenticated;

-- 7. Security-definer helper functions in `private` schema (always scoped to auth.uid())
create or replace function private.is_server_member(p_server_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, private
as $$
  select exists (
    select 1
    from public.server_members sm
    where sm.server_id = p_server_id
      and sm.user_id = (select auth.uid())
  );
$$;

create or replace function private.has_server_role(p_server_id uuid, p_roles text[])
returns boolean
language sql
stable
security definer
set search_path = public, private
as $$
  select exists (
    select 1
    from public.server_members sm
    where sm.server_id = p_server_id
      and sm.user_id = (select auth.uid())
      and sm.role = any(p_roles)
  );
$$;

create or replace function private.can_access_channel(p_channel_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, private
as $$
  select exists (
    select 1
    from public.channels c
    join public.server_members sm
      on sm.server_id = c.server_id
     and sm.user_id = (select auth.uid())
    where c.id = p_channel_id
      and (
        c.is_private = false
        or sm.role in ('Owner', 'Admin')
        or exists (
          select 1
          from public.channel_members cm
          where cm.channel_id = c.id
            and cm.user_id = (select auth.uid())
        )
      )
  );
$$;

revoke all on function private.is_server_member(uuid) from public, anon;
revoke all on function private.has_server_role(uuid, text[]) from public, anon;
revoke all on function private.can_access_channel(uuid) from public, anon;
grant execute on function private.is_server_member(uuid) to authenticated;
grant execute on function private.has_server_role(uuid, text[]) to authenticated;
grant execute on function private.can_access_channel(uuid) to authenticated;

-- 8. Enable Row Level Security
alter table public.servers enable row level security;
alter table public.server_members enable row level security;
alter table public.channels enable row level security;
alter table public.channel_members enable row level security;

-- Servers RLS policies
drop policy if exists "Members can view their servers" on public.servers;
create policy "Members can view their servers"
  on public.servers
  for select
  to authenticated
  using (
    owner_id = (select auth.uid())
    or private.is_server_member(id)
  );

drop policy if exists "Authenticated users can create servers" on public.servers;
create policy "Authenticated users can create servers"
  on public.servers
  for insert
  to authenticated
  with check (owner_id = (select auth.uid()));

drop policy if exists "Owners and admins can update servers" on public.servers;
create policy "Owners and admins can update servers"
  on public.servers
  for update
  to authenticated
  using (private.has_server_role(id, array['Owner', 'Admin']))
  with check (private.has_server_role(id, array['Owner', 'Admin']));

drop policy if exists "Only owners can delete servers" on public.servers;
create policy "Only owners can delete servers"
  on public.servers
  for delete
  to authenticated
  using (owner_id = (select auth.uid()));

-- Server Members RLS policies
drop policy if exists "Members can view fellow server members" on public.server_members;
create policy "Members can view fellow server members"
  on public.server_members
  for select
  to authenticated
  using (private.is_server_member(server_id));

drop policy if exists "Server owners can add initial member row" on public.server_members;
create policy "Server owners can add initial member row"
  on public.server_members
  for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.servers s
      where s.id = server_id and s.owner_id = (select auth.uid())
    )
  );

drop policy if exists "Owners and admins can update member roles" on public.server_members;
create policy "Owners and admins can update member roles"
  on public.server_members
  for update
  to authenticated
  using (
    (
      private.has_server_role(server_id, array['Owner'])
      and user_id <> (select auth.uid())
    )
    or (
      private.has_server_role(server_id, array['Admin'])
      and role in ('Moderator', 'Member')
    )
  )
  with check (
    private.has_server_role(server_id, array['Owner'])
    or (
      private.has_server_role(server_id, array['Admin'])
      and role in ('Admin', 'Moderator', 'Member')
    )
  );

drop policy if exists "Members can leave or be removed by authorized roles" on public.server_members;
create policy "Members can leave or be removed by authorized roles"
  on public.server_members
  for delete
  to authenticated
  using (
    (user_id = (select auth.uid()) and role <> 'Owner')
    or (
      private.has_server_role(server_id, array['Owner'])
      and user_id <> (select auth.uid())
    )
    or (
      private.has_server_role(server_id, array['Admin'])
      and role in ('Moderator', 'Member')
    )
  );

-- Channels RLS policies
drop policy if exists "Authorized members can view channels" on public.channels;
create policy "Authorized members can view channels"
  on public.channels
  for select
  to authenticated
  using (private.can_access_channel(id));

drop policy if exists "Staff can create channels" on public.channels;
create policy "Staff can create channels"
  on public.channels
  for insert
  to authenticated
  with check (private.has_server_role(server_id, array['Owner', 'Admin', 'Moderator']));

drop policy if exists "Staff can update channels" on public.channels;
create policy "Staff can update channels"
  on public.channels
  for update
  to authenticated
  using (private.has_server_role(server_id, array['Owner', 'Admin', 'Moderator']))
  with check (private.has_server_role(server_id, array['Owner', 'Admin', 'Moderator']));

drop policy if exists "Owners and admins can delete channels" on public.channels;
create policy "Owners and admins can delete channels"
  on public.channels
  for delete
  to authenticated
  using (private.has_server_role(server_id, array['Owner', 'Admin']));

-- Channel Members RLS policies (private channel access list)
drop policy if exists "Authorized users can view private channel members" on public.channel_members;
create policy "Authorized users can view private channel members"
  on public.channel_members
  for select
  to authenticated
  using (
    user_id = (select auth.uid())
    or exists (
      select 1 from public.channels c
      where c.id = channel_id
        and private.has_server_role(c.server_id, array['Owner', 'Admin', 'Moderator'])
    )
  );

drop policy if exists "Staff can grant private channel access" on public.channel_members;
create policy "Staff can grant private channel access"
  on public.channel_members
  for insert
  to authenticated
  with check (
    exists (
      select 1
      from public.channels c
      where c.id = channel_id
        and private.has_server_role(c.server_id, array['Owner', 'Admin', 'Moderator'])
        and exists (
          select 1 from public.server_members sm
          where sm.server_id = c.server_id and sm.user_id = channel_members.user_id
        )
    )
  );

drop policy if exists "Staff can revoke private channel access" on public.channel_members;
create policy "Staff can revoke private channel access"
  on public.channel_members
  for delete
  to authenticated
  using (
    exists (
      select 1 from public.channels c
      where c.id = channel_id
        and private.has_server_role(c.server_id, array['Owner', 'Admin', 'Moderator'])
    )
  );

-- 9. Updated_at triggers
drop trigger if exists servers_set_updated_at on public.servers;
create trigger servers_set_updated_at
  before update on public.servers
  for each row
  execute function public.set_updated_at();

drop trigger if exists channels_set_updated_at on public.channels;
create trigger channels_set_updated_at
  before update on public.channels
  for each row
  execute function public.set_updated_at();

-- 10. Atomic RPC: Create a server with Owner membership and starter channels
create or replace function public.create_server(
  p_name text,
  p_description text default '',
  p_icon_color text default 'from-violet-600 to-indigo-600'
)
returns uuid
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_clean_name text := trim(coalesce(p_name, ''));
  v_short text;
  v_invite text;
  v_server_id uuid;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if char_length(v_clean_name) < 2 or char_length(v_clean_name) > 60 then
    raise exception 'Server name must be between 2 and 60 characters';
  end if;

  v_short := upper(
    coalesce(
      nullif(regexp_replace(
        (select string_agg(left(word, 1), '') from unnest(regexp_split_to_array(v_clean_name, '\s+')) with ordinality as t(word, ord) where ord <= 2),
        '[^A-Za-z0-9]', '', 'g'
      ), ''),
      'MC'
    )
  );

  v_invite := v_short || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));

  insert into public.servers (name, short_name, description, icon_color, invite_code, owner_id)
  values (v_clean_name, left(v_short, 3), coalesce(trim(p_description), ''), coalesce(p_icon_color, 'from-violet-600 to-indigo-600'), v_invite, v_user_id)
  returning id into v_server_id;

  insert into public.server_members (server_id, user_id, role)
  values (v_server_id, v_user_id, 'Owner');

  insert into public.channels (server_id, name, category, type, is_private, topic, position, created_by)
  values
    (v_server_id, 'general', 'Text Channels', 'text', false, coalesce(nullif(trim(p_description), ''), 'Welcome to ' || v_clean_name || '!'), 0, v_user_id),
    (v_server_id, 'Voice Lobby', 'Voice Rooms', 'voice', false, 'Hangout voice & video room', 1, v_user_id);

  return v_server_id;
end;
$$;

-- 11. Atomic RPC: Join a server safely using an invite code
create or replace function public.join_server_by_invite(p_invite_code text)
returns uuid
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_code text := upper(trim(coalesce(p_invite_code, '')));
  v_server_id uuid;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if v_code = '' then
    raise exception 'Please enter an invite code';
  end if;

  select s.id into v_server_id
  from public.servers s
  where upper(s.invite_code) = v_code
  limit 1;

  if v_server_id is null then
    raise exception 'Invalid or expired invite code';
  end if;

  insert into public.server_members (server_id, user_id, role)
  values (v_server_id, v_user_id, 'Member')
  on conflict (server_id, user_id) do nothing;

  return v_server_id;
end;
$$;

-- 12. Atomic RPC: Regenerate a server invite code (Owner/Admin only)
create or replace function public.regenerate_server_invite(p_server_id uuid)
returns text
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_short text;
  v_new_code text;
begin
  if not private.has_server_role(p_server_id, array['Owner', 'Admin']) then
    raise exception 'Only server owners and admins can regenerate invite codes';
  end if;

  select short_name into v_short from public.servers where id = p_server_id;
  if v_short is null then
    raise exception 'Server not found';
  end if;

  v_new_code := v_short || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));

  update public.servers
  set invite_code = v_new_code
  where id = p_server_id;

  return v_new_code;
end;
$$;

revoke all on function public.create_server(text, text, text) from public, anon;
revoke all on function public.join_server_by_invite(text) from public, anon;
revoke all on function public.regenerate_server_invite(uuid) from public, anon;
grant execute on function public.create_server(text, text, text) to authenticated;
grant execute on function public.join_server_by_invite(text) to authenticated;
grant execute on function public.regenerate_server_invite(uuid) to authenticated;
