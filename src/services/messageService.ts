import { supabase } from '../lib/supabase';
import type { Attachment, ChatMessage, Reaction } from '../types';

export interface DbMessageRow {
  id: string;
  channel_id: string;
  author_id: string;
  content: string;
  reply_to_id: string | null;
  attachments: Attachment[] | null;
  is_pinned?: boolean | null;
  edited_at: string | null;
  created_at: string;
}

interface DbReactionRow {
  message_id: string;
  user_id: string;
  emoji: string;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatMessageTimestamp(iso: string): string {
  const date = new Date(iso);
  const now = new Date();
  const sameDay =
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear();

  const time = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (sameDay) return time;
  return `${date.toLocaleDateString([], { month: 'short', day: 'numeric' })} ${time}`;
}

export async function signAttachmentUrls(
  attachments: Attachment[]
): Promise<Attachment[]> {
  if (!supabase || attachments.length === 0) return attachments;

  const pathsToSign = Array.from(
    new Set(attachments.map((a) => a.path).filter((p): p is string => Boolean(p)))
  );
  if (pathsToSign.length === 0) return attachments;

  const { data, error } = await supabase.storage
    .from('chat-attachments')
    .createSignedUrls(pathsToSign, 3600);

  if (error || !data) return attachments;

  const urlMap = new Map<string, string>();
  for (const item of data) {
    if (item.path && item.signedUrl) {
      urlMap.set(item.path, item.signedUrl);
    }
  }

  return attachments.map((att) =>
    att.path && urlMap.has(att.path) ? { ...att, url: urlMap.get(att.path) } : att
  );
}

function buildReactionsMap(
  rows: DbReactionRow[],
  currentUserId: string
): Record<string, Reaction[]> {
  const grouped: Record<string, Record<string, { count: number; reactedByMe: boolean }>> = {};

  for (const row of rows) {
    if (!grouped[row.message_id]) grouped[row.message_id] = {};
    if (!grouped[row.message_id][row.emoji]) {
      grouped[row.message_id][row.emoji] = { count: 0, reactedByMe: false };
    }
    grouped[row.message_id][row.emoji].count += 1;
    if (row.user_id === currentUserId) {
      grouped[row.message_id][row.emoji].reactedByMe = true;
    }
  }

  const result: Record<string, Reaction[]> = {};
  for (const [msgId, emojiMap] of Object.entries(grouped)) {
    result[msgId] = Object.entries(emojiMap).map(([emoji, info]) => ({
      emoji,
      count: info.count,
      reactedByMe: info.reactedByMe,
    }));
  }
  return result;
}

export async function fetchChannelMessages(
  channelId: string,
  currentUserId: string,
  searchQuery?: string
): Promise<ChatMessage[]> {
  if (!supabase) throw new Error('Supabase is not configured.');

  let query = supabase
    .from('messages')
    .select('id, channel_id, author_id, content, reply_to_id, attachments, is_pinned, edited_at, created_at')
    .eq('channel_id', channelId)
    .order('created_at', { ascending: true })
    .limit(150);

  const trimmedSearch = searchQuery?.trim();
  if (trimmedSearch) {
    query = query.ilike('content', `%${trimmedSearch}%`);
  }

  const { data: msgRows, error } = await query.returns<DbMessageRow[]>();
  if (error) throw new Error(error.message);

  const rows = msgRows ?? [];
  if (rows.length === 0) return [];

  const messageIds = rows.map((m) => m.id);
  const { data: reactionRows, error: reactionErr } = await supabase
    .from('message_reactions')
    .select('message_id, user_id, emoji')
    .in('message_id', messageIds)
    .returns<DbReactionRow[]>();

  if (reactionErr) throw new Error(reactionErr.message);

  const reactionsByMessage = buildReactionsMap(reactionRows ?? [], currentUserId);

  const allAttachments = rows.flatMap((r) => r.attachments ?? []);
  const signedAll = await signAttachmentUrls(allAttachments);
  const signedById = new Map<string, Attachment>();
  for (const att of signedAll) {
    signedById.set(att.id, att);
  }

  return rows.map((row) => ({
    id: row.id,
    channelId: row.channel_id,
    authorId: row.author_id,
    content: row.content,
    createdAt: formatMessageTimestamp(row.created_at),
    createdAtIso: row.created_at,
    edited: Boolean(row.edited_at),
    pinned: Boolean(row.is_pinned),
    replyToId: row.reply_to_id ?? undefined,
    reactions: reactionsByMessage[row.id] ?? [],
    attachments: (row.attachments ?? []).map((att) => signedById.get(att.id) ?? att),
  }));
}

export type MessageSearchFilter = 'all' | 'links' | 'media' | 'from_me';

export async function searchChannelMessagesInDb(params: {
  channelId: string;
  currentUserId: string;
  query?: string;
  filter?: MessageSearchFilter;
  matchingAuthorIds?: string[];
}): Promise<ChatMessage[]> {
  if (!supabase) return [];

  let q = supabase
    .from('messages')
    .select('id, channel_id, author_id, content, reply_to_id, attachments, is_pinned, edited_at, created_at')
    .eq('channel_id', params.channelId)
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

  const { data: rows, error } = await q.returns<DbMessageRow[]>();
  if (error || !rows || rows.length === 0) return [];

  const allAttachments = rows.flatMap((r) => r.attachments ?? []);
  const signedAll = await signAttachmentUrls(allAttachments);
  const signedById = new Map<string, Attachment>();
  for (const att of signedAll) {
    signedById.set(att.id, att);
  }

  return rows.map((row) => ({
    id: row.id,
    channelId: row.channel_id,
    authorId: row.author_id,
    content: row.content,
    createdAt: formatMessageTimestamp(row.created_at),
    createdAtIso: row.created_at,
    edited: Boolean(row.edited_at),
    pinned: Boolean(row.is_pinned),
    replyToId: row.reply_to_id ?? undefined,
    reactions: [],
    attachments: (row.attachments ?? []).map((att) => signedById.get(att.id) ?? att),
  }));
}

export async function uploadChannelFiles(
  channelId: string,
  userId: string,
  files: File[]
): Promise<Attachment[]> {
  if (!supabase) throw new Error('Supabase is not configured.');

  const uploaded: Attachment[] = [];

  for (const file of files) {
    if (file.size > 10 * 1024 * 1024) {
      throw new Error(`"${file.name}" exceeds the 10 MB limit.`);
    }

    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const storagePath = `${channelId}/${userId}/${Date.now()}-${safeName}`;

    const { error: uploadErr } = await supabase.storage
      .from('chat-attachments')
      .upload(storagePath, file, {
        cacheControl: '3600',
        upsert: false,
      });

    if (uploadErr) throw new Error(uploadErr.message);

    const { data: signed } = await supabase.storage
      .from('chat-attachments')
      .createSignedUrl(storagePath, 3600);

    uploaded.push({
      id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: file.name,
      size: formatBytes(file.size),
      type: file.type.startsWith('image/') ? 'image' : 'file',
      mimeType: file.type,
      path: storagePath,
      url: signed?.signedUrl,
    });
  }

  return uploaded;
}

export async function sendMessageInDb(params: {
  channelId: string;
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
    .from('messages')
    .insert({
      channel_id: params.channelId,
      author_id: params.authorId,
      content: params.content,
      reply_to_id: params.replyToId ?? null,
      attachments: cleanAttachments,
    })
    .select('id, channel_id, author_id, content, reply_to_id, attachments, edited_at, created_at')
    .single<DbMessageRow>();

  if (error) throw new Error(error.message);

  const signedAttachments = await signAttachmentUrls(params.attachments ?? data.attachments ?? []);

  return {
    id: data.id,
    channelId: data.channel_id,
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

export async function editMessageInDb(messageId: string, content: string): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { error } = await supabase
    .from('messages')
    .update({
      content,
      edited_at: new Date().toISOString(),
    })
    .eq('id', messageId);

  if (error) throw new Error(error.message);
}

export async function setMessagePinnedInDb(messageId: string, pinned: boolean): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase
    .from('messages')
    .update({ is_pinned: pinned })
    .eq('id', messageId);
  if (error) {
    throw new Error(error.message);
  }
}

export async function deleteMessageInDb(messageId: string): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { error } = await supabase.from('messages').delete().eq('id', messageId);
  if (error) throw new Error(error.message);
}

export async function toggleReactionInDb(
  messageId: string,
  userId: string,
  emoji: string,
  currentlyReacted: boolean
): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured.');

  if (currentlyReacted) {
    const { error } = await supabase
      .from('message_reactions')
      .delete()
      .eq('message_id', messageId)
      .eq('user_id', userId)
      .eq('emoji', emoji);
    if (error) throw new Error(error.message);
    return;
  }

  const { error } = await supabase.from('message_reactions').insert({
    message_id: messageId,
    user_id: userId,
    emoji,
  });
  if (error && !error.message.toLowerCase().includes('duplicate')) {
    throw new Error(error.message);
  }
}
