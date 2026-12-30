import { useMemo, useState, type FormEvent } from 'react';
import {
  Bookmark,
  Check,
  Copy,
  Gamepad2,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import type { Server } from '../../types';
import type {
  BookmarkedMessageItem,
  SquadGameUidEntry,
} from '../../utils/hubStorage';
import { formatVoiceDuration, parseVoiceMessageToken } from '../../utils/voiceMessage';
import { parseSquadPingMessage } from '../../utils/squadPing';
import { parseBotMessageToken } from '../../utils/botEngine';
import { HubHeader } from './HubHeader';

interface VaultViewProps {
  activeServer: Server | null;
  currentUserId: string;
  currentUserName: string;
  gameUids: SquadGameUidEntry[];
  bookmarks: BookmarkedMessageItem[];
  onSaveGameUids: (next: SquadGameUidEntry[]) => void;
  onRemoveBookmark: (id: string) => void;
  onBack: () => void;
  onOpenMobileMenu: () => void;
  hasUnreadIndicator?: boolean;
}

const UID_GAMES = ['Free Fire', 'BGMI', 'Valorant', 'COD Mobile', 'Minecraft', 'Custom'];

export function VaultView({
  activeServer,
  currentUserId,
  currentUserName,
  gameUids,
  bookmarks,
  onSaveGameUids,
  onRemoveBookmark,
  onBack,
  onOpenMobileMenu,
  hasUnreadIndicator = false,
}: VaultViewProps) {
  const [uidSearch, setUidSearch] = useState('');
  const [formGame, setFormGame] = useState('Free Fire');
  const [formIgn, setFormIgn] = useState(currentUserName);
  const [formUid, setFormUid] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [uidNotice, setUidNotice] = useState<string | null>(null);

  const filteredUids = useMemo(() => {
    const q = uidSearch.trim().toLowerCase();
    if (!q) return gameUids;
    return gameUids.filter(
      (entry) =>
        entry.playerName.toLowerCase().includes(q) ||
        entry.inGameName.toLowerCase().includes(q) ||
        entry.game.toLowerCase().includes(q) ||
        entry.uid.toLowerCase().includes(q)
    );
  }, [gameUids, uidSearch]);

  const copyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const inp = document.createElement('input');
      inp.value = text;
      document.body.appendChild(inp);
      inp.select();
      document.execCommand('copy');
      document.body.removeChild(inp);
    }
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
  };

  const handleSaveUid = (e: FormEvent) => {
    e.preventDefault();
    const cleanUid = formUid.trim();
    const cleanIgn = formIgn.trim() || currentUserName;
    if (!cleanUid) return;

    const existingIdx = gameUids.findIndex(
      (item) => item.userId === currentUserId && item.game === formGame
    );
    const nextEntry: SquadGameUidEntry = {
      id: existingIdx >= 0 ? gameUids[existingIdx].id : `uid-${Date.now()}`,
      userId: currentUserId,
      playerName: currentUserName,
      game: formGame,
      inGameName: cleanIgn,
      uid: cleanUid,
      updatedAt: new Date().toLocaleDateString([], { month: 'short', day: 'numeric' }),
    };

    const nextList =
      existingIdx >= 0
        ? gameUids.map((item, idx) => (idx === existingIdx ? nextEntry : item))
        : [nextEntry, ...gameUids];

    onSaveGameUids(nextList);
    setFormUid('');
    setUidNotice(`Saved your ${formGame} UID!`);
    window.setTimeout(() => setUidNotice(null), 2200);
  };

  const formatBookmarkPreview = (bm: BookmarkedMessageItem): string => {
    const bot = parseBotMessageToken(bm.content);
    if (bot) return bot.roomCode ? `${bot.title} — Code: ${bot.roomCode}` : bot.title;
    const squad = parseSquadPingMessage(bm.content);
    if (squad) return `🔥 ${squad.hostName} — ${squad.voiceChannelName}`;
    const voice = parseVoiceMessageToken(bm.content);
    if (voice) return `🎤 Voice message (${formatVoiceDuration(voice.durationSec)})`;
    return bm.content || bm.attachments?.[0]?.name || 'Saved message';
  };

  return (
    <div className="flex min-h-0 w-full max-w-full min-w-0 flex-1 flex-col overflow-hidden bg-[#121218]">
      <HubHeader
        title="Saved Vault & Game UIDs"
        subtitle={
          activeServer
            ? `${activeServer.name} • Squad UID Directory & Bookmarks`
            : 'Squad UID Directory & Bookmarked Messages'
        }
        icon={<Bookmark className="h-4 w-4 text-[#EC4899]" />}
        iconWrapperClass="bg-[#EC4899]/20 text-[#EC4899]"
        onBack={onBack}
        onOpenMobileMenu={onOpenMobileMenu}
        hasUnreadIndicator={hasUnreadIndicator}
      />

      <div className="w-full max-w-full min-w-0 flex-1 space-y-5 overflow-y-auto overflow-x-hidden p-3.5 sm:p-6">
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* Squad Game UID Directory */}
          <section className="flex min-w-0 flex-col gap-4 rounded-2xl border border-[#EC4899]/35 bg-[#1E1B2E] p-4 shadow-lg">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-bold text-white">
                <Gamepad2 className="h-4 w-4 text-[#EC4899]" />
                Squad Game UID Directory
              </h2>
              <p className="mt-0.5 text-xs text-zinc-400">
                Save your Free Fire / BGMI / Valorant IDs so teammates can copy them in one tap.
              </p>
            </div>

            <form
              onSubmit={handleSaveUid}
              className="space-y-2.5 rounded-xl border border-violet-500/20 bg-[#121218] p-3"
            >
              <p className="text-[11px] font-bold uppercase tracking-wider text-pink-300">
                Add / Update My UID
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <select
                  value={formGame}
                  onChange={(e) => setFormGame(e.target.value)}
                  className="rounded-lg border border-violet-500/25 bg-[#1E1B2E] px-2.5 py-1.5 text-xs text-white focus:border-[#EC4899] focus:outline-none"
                >
                  {UID_GAMES.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={formIgn}
                  onChange={(e) => setFormIgn(e.target.value)}
                  placeholder="In-Game Name"
                  className="rounded-lg border border-violet-500/25 bg-[#1E1B2E] px-2.5 py-1.5 text-xs text-white focus:border-[#EC4899] focus:outline-none"
                />
                <input
                  type="text"
                  value={formUid}
                  onChange={(e) => setFormUid(e.target.value)}
                  placeholder="UID / Riot ID"
                  className="rounded-lg border border-violet-500/25 bg-[#1E1B2E] px-2.5 py-1.5 font-mono text-xs text-white placeholder:font-sans focus:border-[#EC4899] focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-emerald-300">{uidNotice ?? ''}</span>
                <button
                  type="submit"
                  disabled={!formUid.trim()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#EC4899] px-3.5 py-1.5 text-xs font-bold text-white transition hover:brightness-110 disabled:opacity-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Save UID
                </button>
              </div>
            </form>

            {/* Search UIDs */}
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                value={uidSearch}
                onChange={(e) => setUidSearch(e.target.value)}
                placeholder="Search player, game, or UID..."
                className="w-full rounded-xl border border-violet-500/20 bg-[#121218] py-1.5 pl-8 pr-3 text-xs text-white placeholder:text-zinc-500 focus:border-[#EC4899] focus:outline-none"
              />
            </div>

            {filteredUids.length === 0 ? (
              <div className="rounded-xl border border-dashed border-violet-500/20 bg-[#121218] px-4 py-8 text-center text-xs text-zinc-400">
                No UIDs saved yet. Add yours above!
              </div>
            ) : (
              <div className="max-h-72 space-y-2 overflow-y-auto pr-0.5">
                {filteredUids.map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[#EC4899]/25 bg-[#121218] px-3 py-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="rounded bg-[#EC4899]/20 px-1.5 py-0.5 text-[10px] font-bold text-pink-200">
                          {entry.game}
                        </span>
                        <span className="truncate text-xs font-bold text-white">
                          {entry.inGameName}
                        </span>
                      </div>
                      <p className="mt-1 truncate font-mono text-xs font-semibold text-[#e0aaff]">
                        {entry.uid}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void copyText(entry.id, entry.uid)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#9D4EDD] px-2.5 py-1 text-[10px] font-bold text-white hover:brightness-110"
                      >
                        {copiedId === entry.id ? (
                          <>
                            <Check className="h-3 w-3" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            Copy
                          </>
                        )}
                      </button>
                      {entry.userId === currentUserId && (
                        <button
                          type="button"
                          onClick={() =>
                            onSaveGameUids(gameUids.filter((u) => u.id !== entry.id))
                          }
                          className="rounded-lg p-1 text-zinc-400 hover:bg-rose-500/20 hover:text-rose-300"
                          title="Delete UID"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Bookmarked Messages & Clips */}
          <section className="flex min-w-0 flex-col gap-4 rounded-2xl border border-[#9D4EDD]/35 bg-[#1E1B2E] p-4 shadow-lg">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-bold text-white">
                <Bookmark className="h-4 w-4 text-[#c77dff]" />
                Bookmarked Messages &amp; Clips ({bookmarks.length})
              </h2>
              <p className="mt-0.5 text-xs text-zinc-400">
                Hover or tap any message in chat and click the Bookmark icon to save important codes, notes, or clips here.
              </p>
            </div>

            {bookmarks.length === 0 ? (
              <div className="rounded-xl border border-dashed border-violet-500/20 bg-[#121218] px-4 py-12 text-center text-xs text-zinc-400">
                No bookmarked messages yet. Save messages or room codes from any text channel or DM!
              </div>
            ) : (
              <div className="max-h-[420px] space-y-2.5 overflow-y-auto pr-0.5">
                {bookmarks.map((bm) => {
                  const preview = formatBookmarkPreview(bm);
                  return (
                    <div
                      key={bm.id}
                      className="rounded-xl border border-[#9D4EDD]/25 bg-[#121218] p-3"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="truncate font-semibold text-white">
                          {bm.authorName}{' '}
                          <span className="font-normal text-[#c77dff]">
                            in {bm.channelLabel}
                          </span>
                        </span>
                        <span className="shrink-0 text-[10px] text-zinc-500">
                          {bm.createdAt}
                        </span>
                      </div>
                      <p className="mt-1.5 whitespace-pre-wrap break-words text-xs leading-relaxed text-zinc-200">
                        {preview}
                      </p>
                      <div className="mt-2.5 flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => void copyText(bm.id, preview)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#9D4EDD]/40 bg-[#1E1B2E] px-2.5 py-1 text-[10px] font-semibold text-[#e0aaff] hover:border-[#9D4EDD] hover:text-white"
                        >
                          {copiedId === bm.id ? (
                            <>
                              <Check className="h-3 w-3" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" />
                              Copy
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveBookmark(bm.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-[#1E1B2E] px-2.5 py-1 text-[10px] font-semibold text-rose-300 hover:bg-rose-500/15"
                        >
                          <Trash2 className="h-3 w-3" />
                          Remove
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
