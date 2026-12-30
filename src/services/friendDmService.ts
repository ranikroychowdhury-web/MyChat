import { supabase } from '../lib/supabase';
import { normalizeGameStatusState } from '../data/gameStatus';
import type {
  Attachment,
  ChatMessage,
  DirectMessageThread,
  FriendRelation,
  Reaction,
  UserProfile,
  UserStatus,
} from '../types';
import {
  formatMessageTimestamp,
  signAttachmentUrls,
  type MessageSearchFilter,
} from './messageService';

interface ProfileRow {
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

interface FriendshipRow {
  id: string;
  user_low: string;
  user_high: string;
  requester_id: string;
  status: 'pending' | 'accepted' | 'blocked';
  created_at: string;
  updated_at: string;
}

interface DmThreadRow {
  id: string;
  user_low: string;
  user_high: string;
  updated_at: string;
}

interface DmMessageRow {
  id: string;
  thread_id: string;
  author_id: string;
  content: string;
  reply_to_id: string | null;
  attachments: Attachment[] | null;
  is_pinned?: boolean | null;
  edited_at: string | null;
  created_at: string;
}

interface DmReactionRow {
  message_id: string;
  user_id: string;
  emoji: string;
}

function canonicalPair(a: string, b: string): [string, string] {
  return a < b ? [a, b] : [b, a];
}

function mapProfileRow(row: ProfileRow): UserProfile {
  const displayName = row.display_name || row.username || 'User';
  const status = row.status || 'online';
  return {
    id: row.id,
    username: row.username || 'user',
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
    joinedAt: row.created_at
      ? new Date(row.created_at).toLocaleDateString(undefined, {
          month: 'short',
          year: 'numeric',
        })
      : '',
  };
}

export async function fetchFriendsAndThreads(currentUserId: string): Promise<{
  friends: FriendRelation[];
  dmThreads: DirectMessageThread[];
  profilesById: Record<string, UserProfile>;
  blockedByOtherIds: string[];
}> {
  if (!supabase) throw new Error('Supabase is not configured.');

  const [friendshipsRes, threadsRes] = await Promise.all([
    supabase
      .from('friendships')
      .select('id, user_low, user_high, requester_id, status, created_at, updated_at')
      .or(`user_low.eq.${currentUserId},user_high.eq.${currentUserId}`)
      .returns<FriendshipRow[]>(),
    supabase
      .from('dm_threads')
      .select('id, user_low, user_high, updated_at')
      .or(`user_low.eq.${currentUserId},user_high.eq.${currentUserId}`)
      .order('updated_at', { ascending: false })
      .returns<DmThreadRow[]>(),
  ]);

  if (friendshipsRes.error) throw new Error(friendshipsRes.error.message);
  if (threadsRes.error) throw new Error(threadsRes.error.message);

  const friendshipRows = friendshipsRes.data ?? [];
  const threadRows = threadsRes.data ?? [];

  const otherUserIds = new Set<string>();
  for (const row of friendshipRows) {
    otherUserIds.add(row.user_low === currentUserId ? row.user_high : row.user_low);
  }
  for (const row of threadRows) {
    otherUserIds.add(row.user_low === currentUserId ? row.user_high : row.user_low);
  }

  const profilesById: Record<string, UserProfile> = {};
  if (otherUserIds.size > 0) {
    const { data: profileRows, error: profErr } = await supabase
      .from('profiles')
      .select('*')
      .in('id', Array.from(otherUserIds))
      .returns<ProfileRow[]>();
    if (profErr) throw new Error(profErr.message);
    for (const p of profileRows ?? []) {
      profilesById[p.id] = mapProfileRow(p);
    }
  }

  const friends: FriendRelation[] = [];
  const blockedByOtherIds: string[] = [];

  for (const row of friendshipRows) {
    const otherId = row.user_low === currentUserId ? row.user_high : row.user_low;
    if (row.status === 'accepted') {
      friends.push({
        userId: otherId,
        state: 'friend',
        since: new Date(row.updated_at).toLocaleDateString(undefined, {
          month: 'short',
          day: 'numeric',
        }),
      });
    } else if (row.status === 'pending') {
      friends.push({
        userId: otherId,
        state: row.requester_id === currentUserId ? 'outgoing' : 'incoming',
      });
    } else if (row.status === 'blocked') {
      if (row.requester_id === currentUserId) {
        friends.push({ userId: otherId, state: 'blocked' });
      } else {
        blockedByOtherIds.push(otherId);
      }
    }
  }

  // Fetch latest messages across threads for preview text
  const latestByThread: Record<string, { content: string; created_at: string }> = {};
  if (threadRows.length > 0) {
    const { data: recentMsgs } = await supabase
      .from('dm_messages')
      .select('thread_id, content, created_at')
      .in(
        'thread_id',
        threadRows.map((t) => t.id)
      )
      .order('created_at', { ascending: false })
      .limit(100)
      .returns<Array<{ thread_id: string; content: string; created_at: string }>>();

    for (const m of recentMsgs ?? []) {
      if (!latestByThread[m.thread_id]) {
        latestByThread[m.thread_id] = { content: m.content, created_at: m.created_at };
      }
    }
  }

  const dmThreads: DirectMessageThread[] = threadRows.map((t) => {
    const participantId = t.user_low === currentUserId ? t.user_high : t.user_low;
    const latest = latestByThread[t.id];
    return {
      id: t.id,
      participantId,
      unreadCount: 0,
      lastMessagePreview: latest?.content || 'Direct conversation',
      lastMessageTime: latest
        ? formatMessageTimestamp(latest.created_at)
        : formatMessageTimestamp(t.updated_at),
    };
  });

  return { friends, dmThreads, profilesById, blockedByOtherIds };
}

export async function sendFriendRequestByUsername(
  currentUserId: string,
  usernameInput: string
): Promise<string> {
  if (!supabase) throw new Error('Supabase is not configured.');

  const clean = usernameInput.trim().toLowerCase().replace(/^@/, '');
  if (!clean) throw new Error('Please enter a username.');

  const isUuid =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(clean);

  const profileQuery = supabase
    .from('profiles')
    .select('id, username, display_name');

  const { data: target, error: lookupErr } = await (isUuid
    ? profileQuery.eq('id', clean)
    : profileQuery.ilike('username', clean)
  ).maybeSingle<{ id: string; username: string; display_name: string }>();

  if (lookupErr) throw new Error(lookupErr.message);
  if (!target) {
    return `No MyChat user found with username "@${clean}".`;
  }
  if (target.id === currentUserId) {
    return 'You cannot send a friend request to yourself.';
  }

  const [userLow, userHigh] = canonicalPair(currentUserId, target.id);

  const { data: existing, error: existErr } = await supabase
    .from('friendships')
    .select('status, requester_id')
    .eq('user_low', userLow)
    .eq('user_high', userHigh)
    .maybeSingle<{ status: string; requester_id: string }>();

  if (existErr) throw new Error(existErr.message);
  if (existing) {
    if (existing.status === 'accepted') {
      return `You are already friends with ${target.display_name}.`;
    }
    if (existing.status === 'pending') {
      return existing.requester_id === currentUserId
        ? `Friend request already sent to ${target.display_name}.`
        : `${target.display_name} already sent you a request — check Pending!`;
    }
    if (existing.status === 'blocked') {
      return existing.requester_id === currentUserId
        ? `You have blocked ${target.display_name}. Unblock them first to add as a friend.`
        : `Unable to send a friend request to ${target.display_name}.`;
    }
  }

  const { error: insertErr } = await supabase.from('friendships').insert({
    user_low: userLow,
    user_high: userHigh,
    requester_id: currentUserId,
    status: 'pending',
  });

  if (insertErr) throw new Error(insertErr.message);
  return `Friend request sent to ${target.display_name} (@${target.username})!`;
}

export async function acceptFriendRequestInDb(
  currentUserId: string,
  otherUserId: string
): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const [userLow, userHigh] = canonicalPair(currentUserId, otherUserId);
  const { error } = await supabase
    .from('friendships')
    .update({ status: 'accepted' })
    .eq('user_low', userLow)
    .eq('user_high', userHigh);
  if (error) throw new Error(error.message);
}

export async function removeFriendshipInDb(
  currentUserId: string,
  otherUserId: string
): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const [userLow, userHigh] = canonicalPair(currentUserId, otherUserId);
  const { error } = await supabase
    .from('friendships')
    .delete()
    .eq('user_low', userLow)
    .eq('user_high', userHigh);
  if (error) throw new Error(error.message);
}

export async function blockUserInDb(
  currentUserId: string,
  otherUserId: string
): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const [userLow, userHigh] = canonicalPair(currentUserId, otherUserId);
  const { error } = await supabase.from('friendships').upsert(
    {
      user_low: userLow,
      user_high: userHigh,
      requester_id: currentUserId,
      status: 'blocked',
    },
    { onConflict: 'user_low,user_high' }
  );
  if (error) throw new Error(error.message);
}

export async function getOrCreateDmThreadInDb(
  currentUserId: string,
  otherUserId: string
): Promise<string> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const [userLow, userHigh] = canonicalPair(currentUserId, otherUserId);

  const { data: existing, error: fetchErr } = await supabase
    .from('dm_threads')
    .select('id')
    .eq('user_low', userLow)
    .eq('user_high', userHigh)
    .maybeSingle<{ id: string }>();

  if (fetchErr) throw new Error(fetchErr.message);
  if (existing) return existing.id;

  const { data: created, error: createErr } = await supabase
    .from('dm_threads')
    .insert({ user_low: userLow, user_high: userHigh })
    .select('id')
    .single<{ id: string }>();

  if (createErr) throw new Error(createErr.message);
  return created.id;
}

export async function fetchDmMessages(
  threadId: string,
  currentUserId: string,
  searchQuery?: string
): Promise<ChatMessage[]> {
  if (!supabase) throw new Error('Supabase is not configured.');

  let query = supabase
    .from('dm_messages')
    .select('id, thread_id, author_id, content, reply_to_id, attachments, is_pinned, edited_at, created_at')
    .eq('thread_id', threadId)
    .order('created_at', { ascending: true })
    .limit(150);

  const trimmed = searchQuery?.trim();
  if (trimmed) {
    query = query.ilike('content', `%${trimmed}%`);
  }

  const { data: msgRows, error } = await query.returns<DmMessageRow[]>();
  if (error) throw new Error(error.message);

  const rows = msgRows ?? [];
  if (rows.length === 0) return [];

  const msgIds = rows.map((m) => m.id);
  const { data: reactionRows, error: reactErr } = await supabase
    .from('dm_message_reactions')
    .select('message_id, user_id, emoji')
    .in('message_id', msgIds)
    .returns<DmReactionRow[]>();

  if (reactErr) throw new Error(reactErr.message);

  const grouped: Record<string, Record<string, { count: number; reactedByMe: boolean }>> = {};
  for (const r of reactionRows ?? []) {
    if (!grouped[r.message_id]) grouped[r.message_id] = {};
    if (!grouped[r.message_id][r.emoji]) {
      grouped[r.message_id][r.emoji] = { count: 0, reactedByMe: false };
    }
    grouped[r.message_id][r.emoji].count += 1;
    if (r.user_id === currentUserId) {
      grouped[r.message_id][r.emoji].reactedByMe = true;
    }
  }

  const reactionsByMessage: Record<string, Reaction[]> = {};
  for (const [id, map] of Object.entries(grouped)) {
    reactionsByMessage[id] = Object.entries(map).map(([emoji, info]) => ({
      emoji,
      count: info.count,
      reactedByMe: info.reactedByMe,
    }));
  }

  const allAtts = rows.flatMap((r) => r.attachments ?? []);
  const signed = await signAttachmentUrls(allAtts);
  const signedMap = new Map(signed.map((a) => [a.id, a]));

  return rows.map((row) => ({
    id: row.id,
    channelId: row.thread_id,
    authorId: row.author_id,
    content: row.content,
    createdAt: formatMessageTimestamp(row.created_at),
    createdAtIso: row.created_at,
    edited: Boolean(row.edited_at),
    pinned: Boolean(row.is_pinned),
    replyToId: row.reply_to_id ?? undefined,
    reactions: reactionsByMessage[row.id] ?? [],
    attachments: (row.attachments ?? []).map((a) => signedMap.get(a.id) ?? a),
  }));
}

export async function searchDmMessagesInDb(params: {
  threadId: string;
  currentUserId: string;
  query?: string;
  filter?: MessageSearchFilter;
  matchingAuthorIds?: string[];
}): Promise<ChatMessage[]> {
  if (!supabase) return [];

  let q = supabase
    .from('dm_messages')
    .select('id, thread_id, author_id, content, reply_to_id, attachments, is_pinned, edited_at, created_at')
    .eq('thread_id', params.threadId)
    .order('created_at', { ascending: false })
    .limit(50);

  if (params.filter === 'from_me') {
    q = q.eq('author_id', params.currentUserId);
  } else if (params.filter === 'links') {
    q = q.ilike('content', '%http%');
  }

  const trimmed = (params.query ?? '').trim();
  if (trimmed) {
    const safeText = trimmed.replace(/[%,()]/g, ' ').trim();
    const authorIds = (params.matchingAuthorIds ?? []).filter(Boolean);
    if (safeText && authorIds.length > 0 && params.filter !== 'from_me') {
      q = q.or(`content.ilike.%${safeText}%,author_id.in.(${authorIds.join(',')})`);
    } else if (safeText) {
      q = q.ilike('content', `%${safeText}%`);
    }
  }

  const { data: rows, error } = await q.returns<DmMessageRow[]>();
  if (error || !rows || rows.length === 0) return [];

  const allAtts = rows.flatMap((r) => r.attachments ?? []);
  const signed = await signAttachmentUrls(allAtts);
  const signedMap = new Map(signed.map((a) => [a.id, a]));

  return rows.map((row) => ({
    id: row.id,
    channelId: row.thread_id,
    authorId: row.author_id,
    content: row.content,
    createdAt: formatMessageTimestamp(row.created_at),
    createdAtIso: row.created_at,
    edited: Boolean(row.edited_at),
    pinned: Boolean(row.is_pinned),
    replyToId: row.reply_to_id ?? undefined,
    reactions: [],
    attachments: (row.attachments ?? []).map((a) => signedMap.get(a.id) ?? a),
  }));
}

export async function sendDmMessageInDb(params: {
  threadId: string;
  authorId: string;
  content: string;
  replyToId?: string;
  attachments?: Attachment[];
}): Promise<ChatMessage> {
  if (!supabase) throw new Error('Supabase is not configured.');

  const cleanAttachments = (params.attachments ?? []).map((att) => ({
    id: att.id,
    name: att.name,
    size: att.size,
    type: att.type,
    mimeType: att.mimeType,
    path: att.path,
  }));

  const { data, error } = await supabase
    .from('dm_messages')
    .insert({
      thread_id: params.threadId,
      author_id: params.authorId,
      content: params.content,
      reply_to_id: params.replyToId ?? null,
      attachments: cleanAttachments,
    })
    .select('id, thread_id, author_id, content, reply_to_id, attachments, edited_at, created_at')
    .single<DmMessageRow>();

  if (error) throw new Error(error.message);

  // Touch thread updated_at so recent DMs float to top
  await supabase
    .from('dm_threads')
    .update({ updated_at: new Date().toISOString() })
    .eq('id', params.threadId);

  const signedAttachments = await signAttachmentUrls(params.attachments ?? data.attachments ?? []);

  return {
    id: data.id,
    channelId: data.thread_id,
    authorId: data.author_id,
    content: data.content,
    createdAt: formatMessageTimestamp(data.created_at),
    createdAtIso: data.created_at,
    edited: Boolean(data.edited_at),
    replyToId: data.reply_to_id ?? undefined,
    reactions: [],
    attachments: signedAttachments,
  };
}

export async function editDmMessageInDb(messageId: string, content: string): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { error } = await supabase
    .from('dm_messages')
    .update({ content, edited_at: new Date().toISOString() })
    .eq('id', messageId);
  if (error) throw new Error(error.message);
}

export async function setDmMessagePinnedInDb(messageId: string, pinned: boolean): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase
    .from('dm_messages')
    .update({ is_pinned: pinned })
    .eq('id', messageId);
  if (error) {
    throw new Error(error.message);
  }
}

export async function deleteDmMessageInDb(messageId: string): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { error } = await supabase.from('dm_messages').delete().eq('id', messageId);
  if (error) throw new Error(error.message);
}

export async function toggleDmReactionInDb(
  messageId: string,
  userId: string,
  emoji: string,
  currentlyReacted: boolean
): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured.');
  if (currentlyReacted) {
    const { error } = await supabase
      .from('dm_message_reactions')
      .delete()
      .eq('message_id', messageId)
      .eq('user_id', userId)
      .eq('emoji', emoji);
    if (error) throw new Error(error.message);
    return;
  }

  const { error } = await supabase.from('dm_message_reactions').insert({
    message_id: messageId,
    user_id: userId,
    emoji,
  });
  if (error && !error.message.toLowerCase().includes('duplicate')) {
    throw new Error(error.message);
  }
}
