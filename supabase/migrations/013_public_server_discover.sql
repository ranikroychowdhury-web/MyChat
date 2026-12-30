-- ============================================================================
-- MyChat — Public Server Directory & Live Open Lobbies (Discover)
-- ============================================================================

alter table public.servers
  add column if not exists is_public boolean not null default false,
  add column if not exists discover_category text not null default 'Free Fire';

create index if not exists idx_servers_is_public on public.servers(is_public) where is_public = true;

-- Ensure server Owners/Admins can update server settings (icon, is_public, category)
drop policy if exists "Owners and admins can update servers" on public.servers;
create policy "Owners and admins can update servers"
  on public.servers
  for update
  to authenticated
  using (private.has_server_role(id, array['Owner', 'Admin']))
  with check (private.has_server_role(id, array['Owner', 'Admin']));

-- SECURITY DEFINER RPC to browse public discoverable servers without exposing
-- unjoined servers inside the user's joined ServerSidebar query
create or replace function public.list_discoverable_servers()
returns table (
  id uuid,
  name text,
  short_name text,
  description text,
  icon_color text,
  icon_url text,
  invite_code text,
  discover_category text,
  member_count bigint,
  active_voice_count bigint,
  voice_lobbies jsonb
)
language sql
stable
security definer
set search_path = public
as $$
  select
    s.id,
    s.name,
    s.short_name,
    s.description,
    s.icon_color,
    s.icon_url,
    s.invite_code,
    coalesce(nullif(trim(s.discover_category), ''), 'Free Fire') as discover_category,
    (select count(*) from public.server_members sm where sm.server_id = s.id) as member_count,
    (
      select count(*)
      from public.voice_participants vp
      join public.channels vc on vc.id = vp.room_id
      where vc.server_id = s.id
    ) as active_voice_count,
    coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'channelId', vc.id,
            'channelName', vc.name,
            'activeCount', (
              select count(*) from public.voice_participants vp2 where vp2.room_id = vc.id
            )
          )
          order by vc.position asc
        )
        from public.channels vc
        where vc.server_id = s.id
          and vc.type = 'voice'
          and vc.is_private = false
      ),
      '[]'::jsonb
    ) as voice_lobbies
  from public.servers s
  where s.is_public = true
  order by active_voice_count desc, member_count desc, s.created_at desc;
$$;

revoke all on function public.list_discoverable_servers() from public, anon;
grant execute on function public.list_discoverable_servers() to authenticated;
