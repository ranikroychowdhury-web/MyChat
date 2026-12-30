import type { Attachment } from '../types';

export interface AutoReplyRule {
  id: string;
  trigger: string;
  response: string;
  enabled: boolean;
  createdBy: string;
}

export interface SquadGameUidEntry {
  id: string;
  userId: string;
  playerName: string;
  game: string;
  inGameName: string;
  uid: string;
  updatedAt: string;
}

export interface BookmarkedMessageItem {
  id: string;
  channelLabel: string;
  authorName: string;
  content: string;
  createdAt: string;
  attachments?: Attachment[];
  savedAt: string;
}

export const DEFAULT_AUTO_REPLIES: AutoReplyRule[] = [
  {
    id: 'rule-rules',
    trigger: '!rules',
    response:
      'Keep chat chill and respectful, avoid spam, and share custom room codes with /room [game] [code]!',
    enabled: true,
    createdBy: 'Mod Guard',
  },
  {
    id: 'rule-uid',
    trigger: '!uid',
    response:
      'Check the Saved Vault & Game UIDs tab (pink Bookmark icon on the left rail) to copy squad Free Fire / BGMI / Valorant UIDs in one tap!',
    enabled: true,
    createdBy: 'MyChat Bot',
  },
  {
    id: 'rule-schedule',
    trigger: '!schedule',
    response:
      'Daily Ranked Grinds at 8:00 PM IST • Weekend Scrims & Custom Room Tournaments at 9:00 PM IST.',
    enabled: true,
    createdBy: 'Squad Master',
  },
];

function safeReadJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson(key: string, value: unknown): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadAutoReplyRules(serverId: string): AutoReplyRule[] {
  const key = `mychat_auto_replies_${serverId || 'default'}`;
  const stored = safeReadJson<AutoReplyRule[] | null>(key, null);
  return Array.isArray(stored) ? stored : DEFAULT_AUTO_REPLIES;
}

export function saveAutoReplyRules(serverId: string, rules: AutoReplyRule[]): void {
  safeWriteJson(`mychat_auto_replies_${serverId || 'default'}`, rules);
}

export function loadServerGameUids(serverId: string): SquadGameUidEntry[] {
  const list = safeReadJson<SquadGameUidEntry[]>(
    `mychat_game_uids_${serverId || 'default'}`,
    []
  );
  return Array.isArray(list) ? list : [];
}

export function saveServerGameUids(
  serverId: string,
  entries: SquadGameUidEntry[]
): void {
  safeWriteJson(`mychat_game_uids_${serverId || 'default'}`, entries);
}

export function loadBookmarkedMessages(userId: string): BookmarkedMessageItem[] {
  const list = safeReadJson<BookmarkedMessageItem[]>(
    `mychat_bookmarks_${userId || 'guest'}`,
    []
  );
  return Array.isArray(list) ? list : [];
}

export function saveBookmarkedMessages(
  userId: string,
  items: BookmarkedMessageItem[]
): void {
  safeWriteJson(`mychat_bookmarks_${userId || 'guest'}`, items);
}
