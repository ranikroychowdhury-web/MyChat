import { supabase } from '../lib/supabase';
import { getRolePriority } from '../components/common/RoleBadge';
import { normalizeGameStatusState } from '../data/gameStatus';
import type {
  Server,
  ServerChannel,
  ServerMember,
  ServerRole,
  UserProfile,
  UserStatus,
} from '../types';

interface ServerRow {
  id: string;
  name: string;
  short_name: string;
  description: string;
  icon_color: string;
  icon_url: string | null;
  invite_code: string;
  owner_id: string;
  is_public?: boolean | null;
  discover_category?: string | null;
  created_at: string;
}

export const DISCOVER_CATEGORIES = [
  'All',
  'Free Fire',
  'BGMI / Valorant',
  'Chill & Music',
  'Tournaments',
] as const;

export type DiscoverCategory = (typeof DISCOVER_CATEGORIES)[number];

export interface DiscoverOpenLobby {
  channelId: string;
  channelName: string;
  activeCount: number;
}

export interface DiscoverableServer {
  id: string;
  name: string;
  shortName: string;
  description: string;
  iconColor: string;
  iconUrl?: string;
  inviteCode: string;
  category: string;
  memberCount: number;
  activeVoiceCount: number;
  voiceLobbies: DiscoverOpenLobby[];
  isCuratedShowcase?: boolean;
}

interface ChannelRow {
  id: string;
  server_id: string;
  name: string;
  category: string;
  type: 'text' | 'voice';
  is_private: boolean;
  topic: string;
  position: number;
}

interface ProfileJoinedRow {
  id: string;
  username: string;
  display_name: string;
  tag: string;
  avatar_color: string;
  avatar_initials: string;
  avatar_url: string | null;
  banner_color: string;
  banner_url?: string | null;
  status: UserStatus;
  status_state?: string | null;
  custom_status: string | null;
  public_game_uid?: string | null;
  bio: string;
  created_at: string;
}

interface ServerMemberRow {
  server_id: string;
  user_id: string;
  role: ServerRole;
  joined_at: string;
  profiles: ProfileJoinedRow | ProfileJoinedRow[] | null;
}

interface ChannelMemberRow {
  channel_id: string;
  user_id: string;
}

function mapProfile(row: ProfileJoinedRow, role?: ServerRole): UserProfile {
  const displayName = row.display_name || row.username || 'Member';
  const status = row.status || 'online';
  return {
    id: row.id,
    username: row.username || 'member',
    displayName,
    tag: row.tag || '#0001',
    avatarColor: row.avatar_color || 'from-violet-500 to-fuchsia-500',
    avatarInitials: row.avatar_initials || displayName.slice(0, 2).toUpperCase() || 'MC',
    avatarUrl: row.avatar_url ?? undefined,
    bannerColor: row.banner_color || '#5865F2',
    bannerUrl: row.banner_url ?? undefined,
    status,
    statusState: normalizeGameStatusState(row.status_state, status),
    customStatus: row.custom_status ?? '',
    publicGameUid: row.public_game_uid ?? '',
    bio: row.bio ?? '',
    role,
    joinedAt: row.created_at
      ? new Date(row.created_at).toLocaleDateString(undefined, {
          month: 'short',
          year: 'numeric',
        })
      : '',
  };
}

export async function fetchUserCommunities(currentUserId: string): Promise<{
  servers: Server[];
  profilesById: Record<string, UserProfile>;
}> {
  if (!supabase) {
    throw new Error('Supabase is not configured.');
  }

  const { data: serverRows, error: serversError } = await supabase
    .from('servers')
    .select(
      'id, name, short_name, description, icon_color, icon_url, invite_code, owner_id, is_public, discover_category, created_at'
    )
    .order('created_at', { ascending: true })
    .returns<ServerRow[]>();

  if (serversError) throw new Error(serversError.message);
  if (!serverRows || serverRows.length === 0) {
    return { servers: [], profilesById: {} };
  }

  const serverIds = serverRows.map((s) => s.id);

  const [channelsRes, initialMembersRes] = await Promise.all([
    supabase
      .from('channels')
      .select('id, server_id, name, category, type, is_private, topic, position')
      .in('server_id', serverIds)
      .order('position', { ascending: true })
      .order('created_at', { ascending: true })
      .returns<ChannelRow[]>(),
    supabase
      .from('server_members')
      .select(
        'server_id, user_id, role, joined_at, profiles(id, username, display_name, tag, avatar_color, avatar_initials, avatar_url, banner_color, banner_url, status, status_state, custom_status, public_game_uid, bio, created_at)'
      )
      .in('server_id', serverIds)
      .returns<ServerMemberRow[]>(),
  ]);

  if (channelsRes.error) throw new Error(channelsRes.error.message);

  let membersRes = initialMembersRes;
  if (
    membersRes.error &&
    /(status_state|public_game_uid)/i.test(membersRes.error.message)
  ) {
    membersRes = await supabase
      .from('server_members')
      .select(
        'server_id, user_id, role, joined_at, profiles(id, username, display_name, tag, avatar_color, avatar_initials, avatar_url, banner_color, banner_url, status, custom_status, bio, created_at)'
      )
      .in('server_id', serverIds)
      .returns<ServerMemberRow[]>();
  }
  if (membersRes.error) throw new Error(membersRes.error.message);

  const channelRows = channelsRes.data ?? [];
  const memberRows = membersRes.data ?? [];

  const privateChannelIds = channelRows.filter((c) => c.is_private).map((c) => c.id);
  let channelMembersRows: ChannelMemberRow[] = [];

  if (privateChannelIds.length > 0) {
    const cmRes = await supabase
      .from('channel_members')
      .select('channel_id, user_id')
      .in('channel_id', privateChannelIds)
      .returns<ChannelMemberRow[]>();

    if (!cmRes.error && cmRes.data) {
      channelMembersRows = cmRes.data;
    }
  }

  const allowedByChannel = channelMembersRows.reduce<Record<string, string[]>>((acc, row) => {
    if (!acc[row.channel_id]) acc[row.channel_id] = [];
    acc[row.channel_id].push(row.user_id);
    return acc;
  }, {});

  const ownerByServerId = serverRows.reduce<Record<string, string>>((acc, srv) => {
    acc[srv.id] = srv.owner_id;
    return acc;
  }, {});

  const profilesById: Record<string, UserProfile> = {};
  const membersByServer: Record<string, ServerMember[]> = {};

  for (const row of memberRows) {
    const joinedProfile = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;
    if (!joinedProfile) continue;
    const effectiveRole: ServerRole =
      row.user_id === ownerByServerId[row.server_id] ? 'Owner' : row.role;
    const mapped = mapProfile(joinedProfile, effectiveRole);
    const existing = profilesById[mapped.id];
    const keepExistingRole =
      existing?.role && getRolePriority(existing.role) < getRolePriority(effectiveRole);
    profilesById[mapped.id] = keepExistingRole
      ? { ...mapped, role: existing.role }
      : mapped;

    if (!membersByServer[row.server_id]) membersByServer[row.server_id] = [];
    membersByServer[row.server_id].push({
      serverId: row.server_id,
      userId: row.user_id,
      role: effectiveRole,
      joinedAt: row.joined_at,
      profile: mapped,
    });
  }

  const channelsByServer = channelRows.reduce<Record<string, ServerChannel[]>>((acc, ch) => {
    if (!acc[ch.server_id]) acc[ch.server_id] = [];
    acc[ch.server_id].push({
      id: ch.id,
      serverId: ch.server_id,
      name: ch.name,
      category: ch.category,
      type: ch.type,
      isPrivate: ch.is_private,
      topic: ch.topic,
      activeVoiceUserIds: ch.type === 'voice' ? [] : undefined,
      allowedMemberIds: ch.is_private ? (allowedByChannel[ch.id] ?? []) : undefined,
    });
    return acc;
  }, {});

  const servers: Server[] = serverRows.map((srv) => {
    const members = membersByServer[srv.id] ?? [];
    const myMembership = members.find((m) => m.userId === currentUserId);
    return {
      id: srv.id,
      name: srv.name,
      shortName: srv.short_name,
      description: srv.description,
      iconColor: srv.icon_color,
      iconUrl: srv.icon_url ?? undefined,
      inviteCode: srv.invite_code,
      ownerId: srv.owner_id,
      isPublic: Boolean(srv.is_public),
      discoverCategory: srv.discover_category ?? 'Free Fire',
      memberCount: members.length,
      channels: channelsByServer[srv.id] ?? [],
      memberIds: members.map((m) => m.userId),
      members,
      myRole: myMembership?.role ?? (srv.owner_id === currentUserId ? 'Owner' : 'Member'),
    };
  });

  return { servers, profilesById };
}

export async function createServerInDb(params: {
  name: string;
  description: string;
  iconColor?: string;
}): Promise<string> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase.rpc('create_server', {
    p_name: params.name,
    p_description: params.description,
    p_icon_color: params.iconColor ?? 'from-violet-600 to-indigo-600',
  });
  if (error) throw new Error(error.message);
  return data as string;
}

export async function joinServerByInviteInDb(inviteCode: string): Promise<string> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase.rpc('join_server_by_invite', {
    p_invite_code: inviteCode,
  });
  if (error) throw new Error(error.message);
  return data as string;
}

export async function regenerateInviteInDb(serverId: string): Promise<string> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase.rpc('regenerate_server_invite', {
    p_server_id: serverId,
  });
  if (error) throw new Error(error.message);
  return data as string;
}

export async function createChannelInDb(params: {
  serverId: string;
  name: string;
  type: 'text' | 'voice';
  isPrivate: boolean;
  createdBy: string;
  allowedUserIds?: string[];
}): Promise<string> {
  if (!supabase) throw new Error('Supabase is not configured.');

  const category =
    params.type === 'voice'
      ? 'Voice & Video'
      : params.isPrivate
        ? 'Private Channels'
        : 'Text Channels';

  const { data, error } = await supabase
    .from('channels')
    .insert({
      server_id: params.serverId,
      name: params.name,
      category,
      type: params.type,
      is_private: params.isPrivate,
      topic:
        params.type === 'text'
          ? `Channel #${params.name}${params.isPrivate ? ' (Private)' : ''}`
          : 'Voice & video room',
      created_by: params.createdBy,
    })
    .select('id')
    .single<{ id: string }>();

  if (error) throw new Error(error.message);

  if (params.isPrivate && params.allowedUserIds && params.allowedUserIds.length > 0) {
    const rows = params.allowedUserIds.map((userId) => ({
      channel_id: data.id,
      user_id: userId,
    }));
    const { error: cmError } = await supabase.from('channel_members').insert(rows);
    if (cmError) throw new Error(cmError.message);
  }

  return data.id;
}

export async function deleteChannelInDb(channelId: string): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { error } = await supabase.from('channels').delete().eq('id', channelId);
  if (error) throw new Error(error.message);
}

export async function updateMemberRoleInDb(
  serverId: string,
  userId: string,
  role: ServerRole
): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { error } = await supabase
    .from('server_members')
    .update({ role })
    .eq('server_id', serverId)
    .eq('user_id', userId);
  if (error) throw new Error(error.message);
}

export async function removeMemberFromServerInDb(
  serverId: string,
  userId: string
): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { error } = await supabase
    .from('server_members')
    .delete()
    .eq('server_id', serverId)
    .eq('user_id', userId);
  if (error) throw new Error(error.message);
}

export async function syncPrivateChannelMembersInDb(
  channelId: string,
  currentIds: string[],
  nextIds: string[]
): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const toAdd = nextIds.filter((id) => !currentIds.includes(id));
  const toRemove = currentIds.filter((id) => !nextIds.includes(id));

  if (toAdd.length > 0) {
    const { error } = await supabase
      .from('channel_members')
      .insert(toAdd.map((userId) => ({ channel_id: channelId, user_id: userId })));
    if (error) throw new Error(error.message);
  }

  if (toRemove.length > 0) {
    const { error } = await supabase
      .from('channel_members')
      .delete()
      .eq('channel_id', channelId)
      .in('user_id', toRemove);
    if (error) throw new Error(error.message);
  }
}

export async function updateServerIconInDb(
  serverId: string,
  iconUrl: string | null
): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { error } = await supabase
    .from('servers')
    .update({ icon_url: iconUrl })
    .eq('id', serverId);
  if (error) throw new Error(error.message);
}

export async function deleteServerInDb(serverId: string): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { error } = await supabase.from('servers').delete().eq('id', serverId);
  if (error) throw new Error(error.message);
}

export async function updateServerDiscoverInDb(
  serverId: string,
  isPublic: boolean,
  discoverCategory: string
): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { error } = await supabase
    .from('servers')
    .update({
      is_public: isPublic,
      discover_category: discoverCategory,
    })
    .eq('id', serverId);
  if (error) throw new Error(error.message);
}

interface DiscoverRpcRow {
  id: string;
  name: string;
  short_name: string;
  description: string;
  icon_color: string;
  icon_url: string | null;
  invite_code: string;
  discover_category: string;
  member_count: number;
  active_voice_count: number;
  voice_lobbies: DiscoverOpenLobby[] | null;
}

export async function fetchDiscoverableServersInDb(): Promise<DiscoverableServer[]> {
  if (!supabase) return [];
  const { data, error } = await supabase.rpc('list_discoverable_servers');
  if (error || !Array.isArray(data)) return [];

  return (data as DiscoverRpcRow[]).map((row) => ({
    id: row.id,
    name: row.name,
    shortName: row.short_name,
    description: row.description,
    iconColor: row.icon_color || 'from-violet-600 to-fuchsia-600',
    iconUrl: row.icon_url ?? undefined,
    inviteCode: row.invite_code,
    category: row.discover_category || 'Free Fire',
    memberCount: Number(row.member_count) || 1,
    activeVoiceCount: Number(row.active_voice_count) || 0,
    voiceLobbies: Array.isArray(row.voice_lobbies) ? row.voice_lobbies : [],
  }));
}
