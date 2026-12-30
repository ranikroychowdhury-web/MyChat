import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Image as ImageIcon,
  Link2,
  Loader2,
  Search,
  User as UserIcon,
  X,
} from 'lucide-react';
import { extractStickerId, getStickerById } from '../../data/stickers';
import {
  searchChannelMessagesInDb,
  type MessageSearchFilter,
} from '../../services/messageService';
import { searchDmMessagesInDb } from '../../services/friendDmService';
import { extractPollId } from '../../services/pollService';
import type { ChatMessage, UserProfile } from '../../types';
import { parseBotMessageToken } from '../../utils/botEngine';
import { parseSquadPingMessage } from '../../utils/squadPing';
import { parseVoiceMessageToken } from '../../utils/voiceMessage';
import { getRoleUsernameClass, RoleBadge } from '../common/RoleBadge';
import { UserAvatar } from '../common/UserAvatar';
import { cn } from '../../lib/cn';

interface MessageSearchDrawerProps {
  open: boolean;
  streamKind: 'channel' | 'dm';
  streamId: string;
  streamLabel: string;
  messages: ChatMessage[];
  usersById: Record<string, UserProfile>;
  members: UserProfile[];
  currentUserId: string;
  isSupabaseSession: boolean;
  onClose: () => void;
  onJumpToMessage: (message: ChatMessage) => void;
}

const FILTER_PILLS: Array<{
  id: MessageSearchFilter;
  label: string;
  Icon?: typeof Link2;
}> = [
  { id: 'all', label: 'All' },
  { id: 'links', label: 'Has Link', Icon: Link2 },
  { id: 'media', label: 'Has Media', Icon: ImageIcon },
  { id: 'from_me', label: 'From Me', Icon: UserIcon },
];

const URL_MATCH_RE = /(https?:\/\/[^\s]+|www\.[^\s]+)/i;

function getMessagePreviewText(msg: ChatMessage): string {
  const raw = typeof msg.content === 'string' ? msg.content.trim() : '';
  if (!raw) {
    if (msg.attachments && msg.attachments.length > 0) {
      return `Attachment: ${msg.attachments.map((a) => a.name).join(', ')}`;
    }
    return '';
  }

  const voice = parseVoiceMessageToken(raw);
  if (voice) {
    const mins = Math.floor(voice.durationSec / 60);
    const secs = String(Math.floor(voice.durationSec % 60)).padStart(2, '0');
    return `Voice message (${mins}:${secs})`;
  }

  const squad = parseSquadPingMessage(raw);
  if (squad) {
    return squad.note
      ? `Squad Lobby Call: ${squad.note}`
      : `${squad.hostName} started a Squad Lobby Call`;
  }

  const bot = parseBotMessageToken(raw);
  if (bot) {
    return [bot.title, bot.body, bot.roomCode ? `Code: ${bot.roomCode}` : '']
      .filter(Boolean)
      .join(' • ');
  }

  if (extractPollId(raw)) {
    return 'Interactive Poll';
  }

  const stickerId = extractStickerId(raw);
  if (stickerId) {
    const sticker = getStickerById(stickerId);
    return sticker ? `Sticker: ${sticker.label}` : 'Sticker';
  }

  return raw;
}

function hasMediaContent(msg: ChatMessage): boolean {
  if (msg.attachments && msg.attachments.length > 0) return true;
  const raw = typeof msg.content === 'string' ? msg.content.trim() : '';
  if (!raw) return false;
  return Boolean(parseVoiceMessageToken(raw) || extractStickerId(raw));
}

function hasLinkContent(msg: ChatMessage): boolean {
  const raw = typeof msg.content === 'string' ? msg.content : '';
  return URL_MATCH_RE.test(raw);
}

function renderHighlightedText(text: string, query: string) {
  const trimmed = query.trim();
  if (!trimmed) return text;
  const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(${escaped})`, 'gi');
  const parts = text.split(re);
  if (parts.length <= 1) return text;

  const lowerQ = trimmed.toLowerCase();
  return parts.map((part, idx) =>
    part.toLowerCase() === lowerQ ? (
      <mark
        key={idx}
        className="rounded bg-[#9D4EDD]/45 px-0.5 font-semibold text-white"
      >
        {part}
      </mark>
    ) : (
      <span key={idx}>{part}</span>
    )
  );
}

export function MessageSearchDrawer({
  open,
  streamKind,
  streamId,
  streamLabel,
  messages,
  usersById,
  members,
  currentUserId,
  isSupabaseSession,
  onClose,
  onJumpToMessage,
}: MessageSearchDrawerProps) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<MessageSearchFilter>('all');
  const [remoteHits, setRemoteHits] = useState<ChatMessage[]>([]);
  const [searchingRemote, setSearchingRemote] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 60);
    return () => window.clearTimeout(timer);
  }, [open]);

  // Reset remote results when switching channels/DMs
  useEffect(() => {
    setRemoteHits([]);
    setQuery('');
    setFilter('all');
  }, [streamId]);

  const memberRolesById = useMemo(() => {
    const map: Record<string, UserProfile> = {};
    for (const m of members) {
      if (m?.id) map[m.id] = m;
    }
    return map;
  }, [members]);

  const resolveAuthor = useMemo(
    () => (authorId: string): UserProfile => {
      const base = usersById[authorId] ?? memberRolesById[authorId];
      if (base) {
        return {
          ...base,
          role: memberRolesById[authorId]?.role ?? base.role,
        };
      }
      return {
        id: authorId,
        username: 'member',
        displayName: 'Community Member',
        tag: '#0000',
        avatarColor: 'from-violet-600 to-purple-600',
        avatarInitials: 'MC',
        bannerColor: 'from-violet-700 to-purple-700',
        status: 'offline',
        bio: '',
        joinedAt: '',
      };
    },
    [memberRolesById, usersById]
  );

  const matchingAuthorIds = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const pool = [...members, ...Object.values(usersById)];
    const ids = new Set<string>();
    for (const u of pool) {
      if (!u?.id) continue;
      if (
        (u.username ?? '').toLowerCase().includes(q) ||
        (u.displayName ?? '').toLowerCase().includes(q)
      ) {
        ids.add(u.id);
      }
    }
    return Array.from(ids);
  }, [members, query, usersById]);

  // Query Supabase for older matching messages when user enters a keyword or selects a filter
  useEffect(() => {
    if (!open || !isSupabaseSession || !streamId || streamId === 'none') {
      setRemoteHits([]);
      setSearchingRemote(false);
      return;
    }

    const trimmed = query.trim();
    if (!trimmed && filter === 'all') {
      setRemoteHits([]);
      setSearchingRemote(false);
      return;
    }

    let cancelled = false;
    setSearchingRemote(true);

    const timer = window.setTimeout(() => {
      const fn =
        streamKind === 'channel'
          ? searchChannelMessagesInDb({
              channelId: streamId,
              currentUserId,
              query: trimmed,
              filter,
              matchingAuthorIds,
            })
          : searchDmMessagesInDb({
              threadId: streamId,
              currentUserId,
              query: trimmed,
              filter,
              matchingAuthorIds,
            });

      void fn
        .then((rows) => {
          if (!cancelled) setRemoteHits(rows);
        })
        .catch(() => {
          if (!cancelled) setRemoteHits([]);
        })
        .finally(() => {
          if (!cancelled) setSearchingRemote(false);
        });
    }, 260);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    currentUserId,
    filter,
    isSupabaseSession,
    matchingAuthorIds,
    open,
    query,
    streamId,
    streamKind,
  ]);

  const results = useMemo(() => {
    const mergedById = new Map<string, ChatMessage>();
    // Latest loaded messages first (reverse chronological), then older DB hits
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i];
      if (m?.id) mergedById.set(m.id, m);
    }
    for (const r of remoteHits) {
      if (r?.id && !mergedById.has(r.id)) {
        mergedById.set(r.id, r);
      }
    }

    const q = query.trim().toLowerCase();
    const list: ChatMessage[] = [];
    for (const msg of mergedById.values()) {
      if (filter === 'from_me' && msg.authorId !== currentUserId) continue;
      if (filter === 'links' && !hasLinkContent(msg)) continue;
      if (filter === 'media' && !hasMediaContent(msg)) continue;

      if (q) {
        const author = resolveAuthor(msg.authorId);
        const preview = getMessagePreviewText(msg).toLowerCase();
        const raw = (msg.content ?? '').toLowerCase();
        const attachmentText = (msg.attachments ?? [])
          .map((a) => a.name.toLowerCase())
          .join(' ');
        const matchesAuthor =
          author.displayName.toLowerCase().includes(q) ||
          author.username.toLowerCase().includes(q);
        if (
          !preview.includes(q) &&
          !raw.includes(q) &&
          !attachmentText.includes(q) &&
          !matchesAuthor
        ) {
          continue;
        }
      }

      list.push(msg);
      if (list.length >= 60) break;
    }

    return list;
  }, [currentUserId, filter, messages, query, remoteHits, resolveAuthor]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-xs"
      onClick={onClose}
    >
      <aside
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === 'Escape') onClose();
        }}
        className="flex h-full w-full max-w-full flex-col overflow-hidden border-l border-[#9D4EDD]/30 bg-[#121218] text-zinc-100 shadow-2xl sm:max-w-md"
      >
        {/* Header */}
        <div
          className="flex shrink-0 items-center justify-between gap-2 border-b border-violet-500/20 bg-[#1E1B2E] px-4 py-3"
          style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top, 0px))' }}
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#9D4EDD]/25 text-[#e0aaff]">
              <Search className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-sm font-bold text-white">
                Search Messages
              </h2>
              <p className="truncate text-[11px] text-zinc-400">
                {streamLabel} • {results.length}{' '}
                {results.length === 1 ? 'result' : 'results'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close message search"
            className="shrink-0 rounded-lg p-1.5 text-zinc-400 transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Search Input + Quick Filter Pills */}
        <div className="shrink-0 space-y-2.5 border-b border-violet-500/15 bg-[#161324] px-3.5 py-3">
          <div className="relative w-full max-w-full">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#c77dff]" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search keywords, room codes, links, or @users..."
              className="w-full rounded-xl border border-[#9D4EDD]/40 bg-[#121218] py-2 pl-9 pr-9 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-[#9D4EDD] focus:outline-none sm:text-sm"
            />
            {searchingRemote ? (
              <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-[#c77dff]" />
            ) : query ? (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search query"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-zinc-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>

          <div className="flex w-full max-w-full flex-wrap items-center gap-1.5">
            {FILTER_PILLS.map(({ id, label, Icon }) => {
              const active = filter === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setFilter(id)}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition',
                    active
                      ? 'border-[#9D4EDD] bg-[#9D4EDD] text-white shadow-[0_0_12px_rgba(157,78,221,0.45)]'
                      : 'border-violet-500/25 bg-[#121218] text-zinc-300 hover:border-[#9D4EDD]/60 hover:text-white'
                  )}
                >
                  {Icon && <Icon className="h-3 w-3 shrink-0" />}
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Results */}
        <div
          className="min-h-0 w-full max-w-full flex-1 space-y-2 overflow-y-auto overflow-x-hidden px-3 py-3"
          style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom, 0px))' }}
        >
          {results.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-violet-500/25 bg-[#1E1B2E]/50 px-4 py-12 text-center">
              <Search className="mb-2.5 h-8 w-8 text-[#9D4EDD]/75" />
              <p className="text-sm font-semibold text-white">
                {searchingRemote ? 'Searching history...' : 'No matching messages found'}
              </p>
              <p className="mt-1 max-w-xs text-xs text-zinc-400">
                Try another keyword, room code, username, or switch your filter pill above.
              </p>
            </div>
          ) : (
            results.map((msg) => {
              const author = resolveAuthor(msg.authorId);
              const previewText = getMessagePreviewText(msg);

              return (
                <button
                  key={msg.id}
                  type="button"
                  onClick={() => {
                    onJumpToMessage(msg);
                    onClose();
                  }}
                  className="group flex w-full max-w-full min-w-0 items-start gap-2.5 rounded-2xl border border-violet-500/15 bg-[#1E1B2E] p-3 text-left transition hover:border-[#9D4EDD]/70 hover:bg-[#241f38]"
                >
                  <UserAvatar user={author} size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                        <span
                          className={cn(
                            'truncate text-xs font-semibold',
                            getRoleUsernameClass(author.role)
                          )}
                        >
                          {author.displayName}
                        </span>
                        <RoleBadge role={author.role} />
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1 text-[10px] text-zinc-400">
                        <span>{msg.createdAt}</span>
                        <ArrowUpRight className="h-3 w-3 text-[#c77dff] opacity-75 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100" />
                      </span>
                    </div>

                    <p className="mt-1 line-clamp-3 break-words text-xs leading-relaxed text-zinc-200">
                      {renderHighlightedText(previewText, query)}
                    </p>

                    {msg.attachments && msg.attachments.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {msg.attachments.map((att) => (
                          <span
                            key={att.id}
                            className="inline-flex max-w-full items-center gap-1 truncate rounded-md border border-violet-500/25 bg-[#121218] px-2 py-0.5 text-[10px] text-violet-200"
                          >
                            <ImageIcon className="h-2.5 w-2.5 shrink-0 text-[#c77dff]" />
                            <span className="truncate">{att.name}</span>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>
    </div>
  );
}
