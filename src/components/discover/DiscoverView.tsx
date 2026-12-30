import { useMemo, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Compass,
  Flame,
  Gamepad2,
  Loader2,
  Menu,
  Radio,
  RefreshCw,
  Search,
  Sparkles,
  Users,
  Volume2,
  X,
} from 'lucide-react';
import {
  DISCOVER_CATEGORIES,
  type DiscoverableServer,
  type DiscoverCategory,
} from '../../services/communityService';
import type { Server, UserProfile } from '../../types';
import { cn } from '../../lib/cn';

const CURATED_SHOWCASE_HUBS: DiscoverableServer[] = [
  {
    id: 'curated-ff-ranked',
    name: 'Free Fire Ranked Grind',
    shortName: 'FF',
    description:
      'Daily CS-Ranked & BR-Ranked squads, custom room scrims, and active voice callouts.',
    iconColor: 'from-amber-500 via-orange-600 to-rose-600',
    inviteCode: 'FF-RANKED',
    category: 'Free Fire',
    memberCount: 128,
    activeVoiceCount: 6,
    voiceLobbies: [{ channelId: 'curated-vc-1', channelName: 'Ranked Duo / Squad', activeCount: 6 }],
    isCuratedShowcase: true,
  },
  {
    id: 'curated-bgmi-val',
    name: 'BGMI & Valorant Tactical',
    shortName: 'BV',
    description:
      '5-stack competitive queues, TDM 1v1 lobbies, sensitivity tips, and scrim finder.',
    iconColor: 'from-[#9D4EDD] via-violet-600 to-indigo-600',
    inviteCode: 'BGMI-VAL',
    category: 'BGMI / Valorant',
    memberCount: 94,
    activeVoiceCount: 4,
    voiceLobbies: [{ channelId: 'curated-vc-2', channelName: 'Competitive 5-Stack', activeCount: 4 }],
    isCuratedShowcase: true,
  },
  {
    id: 'curated-chill-music',
    name: 'Midnight Watch Party Lounge',
    shortName: 'MW',
    description:
      'Late-night lo-fi beats, YouTube watch parties, chill voice hangouts & anime talk.',
    iconColor: 'from-fuchsia-600 via-purple-600 to-indigo-700',
    inviteCode: 'CHILL-VP',
    category: 'Chill & Music',
    memberCount: 76,
    activeVoiceCount: 3,
    voiceLobbies: [{ channelId: 'curated-vc-3', channelName: 'Music & Chill', activeCount: 3 }],
    isCuratedShowcase: true,
  },
  {
    id: 'curated-tourneys',
    name: 'Weekend Custom Tournaments',
    shortName: 'CT',
    description:
      'Hosted bracket rooms, prize scrim announcements, /team auto-shuffles & room codes.',
    iconColor: 'from-emerald-500 via-teal-600 to-cyan-600',
    inviteCode: 'TOURNEY1',
    category: 'Tournaments',
    memberCount: 152,
    activeVoiceCount: 8,
    voiceLobbies: [{ channelId: 'curated-vc-4', channelName: 'Tournament Stage', activeCount: 8 }],
    isCuratedShowcase: true,
  },
];

interface DiscoverViewProps {
  joinedServers: Server[];
  discoverServers: DiscoverableServer[];
  discoverLoading: boolean;
  usersById: Record<string, UserProfile>;
  onRefreshDiscover: () => Promise<void> | void;
  onJoinByInvite: (inviteCode: string) => Promise<string | null>;
  onOpenJoinedServer: (serverId: string) => void;
  onJoinVoiceChannel: (voiceChannelId: string, serverId?: string) => void;
  onOpenCreateServer: () => void;
  onOpenMobileMenu: () => void;
  onBack: () => void;
  hasUnreadIndicator?: boolean;
}

export function DiscoverView({
  joinedServers,
  discoverServers,
  discoverLoading,
  usersById,
  onRefreshDiscover,
  onJoinByInvite,
  onOpenJoinedServer,
  onJoinVoiceChannel,
  onOpenCreateServer,
  onOpenMobileMenu,
  onBack,
  hasUnreadIndicator = false,
}: DiscoverViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [category, setCategory] = useState<DiscoverCategory>('All');
  const [inviteCodeInput, setInviteCodeInput] = useState('');
  const [joiningKey, setJoiningKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const joinedIds = useMemo(() => new Set(joinedServers.map((s) => s.id)), [joinedServers]);

  // Combine real public servers from Supabase (first) with curated hubs (excluding invite collisions)
  const combinedServers = useMemo(() => {
    const publicMapped: DiscoverableServer[] = [...discoverServers];

    // Also include user's own public/local servers if not already returned
    for (const s of joinedServers) {
      if (s.isPublic && !publicMapped.some((p) => p.id === s.id)) {
        const activeVoice = s.channels
          .filter((c) => c.type === 'voice')
          .reduce((sum, ch) => sum + (ch.activeVoiceUserIds?.length ?? 0), 0);
        publicMapped.push({
          id: s.id,
          name: s.name,
          shortName: s.shortName,
          description: s.description,
          iconColor: s.iconColor,
          iconUrl: s.iconUrl,
          inviteCode: s.inviteCode,
          category: s.discoverCategory || 'Free Fire',
          memberCount: s.memberCount,
          activeVoiceCount: activeVoice,
          voiceLobbies: s.channels
            .filter((c) => c.type === 'voice' && !c.isPrivate)
            .map((c) => ({
              channelId: c.id,
              channelName: c.name,
              activeCount: c.activeVoiceUserIds?.length ?? 0,
            })),
        });
      }
    }

    const existingCodes = new Set(publicMapped.map((s) => s.inviteCode.toLowerCase()));
    const showcaseExtras = CURATED_SHOWCASE_HUBS.filter(
      (c) => !existingCodes.has(c.inviteCode.toLowerCase())
    );

    return [...publicMapped, ...showcaseExtras];
  }, [discoverServers, joinedServers]);

  const filteredServers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return combinedServers.filter((srv) => {
      if (category !== 'All' && srv.category !== category) return false;
      if (!q) return true;
      return (
        srv.name.toLowerCase().includes(q) ||
        srv.description.toLowerCase().includes(q) ||
        srv.category.toLowerCase().includes(q) ||
        srv.inviteCode.toLowerCase().includes(q)
      );
    });
  }, [combinedServers, category, searchQuery]);

  // Live Open Squads: LFG users + active voice rooms across joined & public servers
  const liveSquadEntries = useMemo(() => {
    const items: Array<{
      id: string;
      title: string;
      subtitle: string;
      activeCount: number;
      serverId?: string;
      channelId?: string;
      inviteCode?: string;
      isJoined: boolean;
    }> = [];

    for (const srv of joinedServers) {
      for (const ch of srv.channels) {
        if (ch.type === 'voice' && !ch.isPrivate) {
          const count = ch.activeVoiceUserIds?.length ?? 0;
          if (count > 0) {
            items.push({
              id: ch.id,
              title: `${srv.name} — ${ch.name}`,
              subtitle: `${count} in voice right now`,
              activeCount: count,
              serverId: srv.id,
              channelId: ch.id,
              isJoined: true,
            });
          }
        }
      }
    }

    for (const pub of discoverServers) {
      if (joinedIds.has(pub.id)) continue;
      for (const vc of pub.voiceLobbies) {
        if (vc.activeCount > 0) {
          items.push({
            id: `${pub.id}-${vc.channelId}`,
            title: `${pub.name} — ${vc.channelName}`,
            subtitle: `${vc.activeCount} active • ${pub.category}`,
            activeCount: vc.activeCount,
            inviteCode: pub.inviteCode,
            isJoined: false,
          });
        }
      }
    }

    const lfgPlayers = Object.values(usersById).filter(
      (u) => !u.id.startsWith('bot:') && u.status !== 'offline' && u.statusState === 'lfg'
    );
    for (const player of lfgPlayers.slice(0, 4)) {
      const hostSrv = joinedServers.find((s) => (s.memberIds ?? []).includes(player.id));
      const hostVc = hostSrv?.channels.find((c) => c.type === 'voice' && !c.isPrivate);
      if (hostSrv && hostVc) {
        items.push({
          id: `lfg-${player.id}`,
          title: `${player.displayName} is Looking for Squad`,
          subtitle: player.customStatus || `${hostSrv.name} • ${hostVc.name}`,
          activeCount: (hostVc.activeVoiceUserIds?.length ?? 0) + 1,
          serverId: hostSrv.id,
          channelId: hostVc.id,
          isJoined: true,
        });
      }
    }

    return items.slice(0, 8);
  }, [discoverServers, joinedIds, joinedServers, usersById]);

  const handleQuickInviteSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const clean = inviteCodeInput.trim();
    if (!clean) return;
    setFeedback(null);
    setJoiningKey('quick-invite');
    try {
      const err = await onJoinByInvite(clean);
      if (err) {
        setFeedback({ type: 'err', text: err });
      } else {
        setInviteCodeInput('');
      }
    } finally {
      setJoiningKey(null);
    }
  };

  const handleServerCardAction = async (srv: DiscoverableServer) => {
    setFeedback(null);
    if (joinedIds.has(srv.id)) {
      onOpenJoinedServer(srv.id);
      return;
    }

    if (srv.isCuratedShowcase) {
      setFeedback({
        type: 'ok',
        text: `"${srv.name}" is a featured template — create your own hub or enter a friend's real invite code above!`,
      });
      return;
    }

    setJoiningKey(srv.id);
    try {
      const err = await onJoinByInvite(srv.inviteCode);
      if (err) {
        setFeedback({ type: 'err', text: err });
      }
    } finally {
      setJoiningKey(null);
    }
  };

  return (
    <div className="flex min-h-0 w-full max-w-full min-w-0 flex-1 flex-col overflow-hidden bg-[#121218]">
      {/* Top Bar */}
      <div
        className="safe-area-top w-full max-w-full min-w-0 shrink-0 border-b border-violet-500/15 bg-[#151221]/95 backdrop-blur-md"
        style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
      >
        <div className="flex h-14 w-full min-w-0 items-center justify-between gap-2 px-3 sm:px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={onOpenMobileMenu}
              className="relative shrink-0 rounded-lg p-1.5 text-zinc-300 hover:bg-violet-500/15 md:hidden"
              aria-label="Open navigation sidebar"
            >
              <Menu className="h-5 w-5" />
              {hasUnreadIndicator && (
                <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-[#9D4EDD] shadow-[0_0_8px_#9D4EDD]" />
              )}
            </button>
            <button
              type="button"
              onClick={onBack}
              className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-[#9D4EDD]/40 bg-[#1E1B2E] px-2.5 py-1.5 text-xs font-semibold text-purple-200 transition hover:border-[#9D4EDD] hover:text-white"
              title="Back to #general chat"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back</span>
            </button>
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#23A55A]/20 text-emerald-400">
              <Compass className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-bold text-white sm:text-base">
                Discover Communities
              </h1>
              <p className="hidden truncate text-[11px] text-zinc-400 sm:block">
                Browse public gaming hubs, live squads &amp; join via invite code
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => void onRefreshDiscover()}
              disabled={discoverLoading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#9D4EDD]/35 bg-[#1E1B2E] px-2.5 py-1.5 text-xs font-semibold text-purple-200 transition hover:border-[#9D4EDD] hover:text-white disabled:opacity-60"
            >
              <RefreshCw className={cn('h-3.5 w-3.5', discoverLoading && 'animate-spin')} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <button
              type="button"
              onClick={onOpenCreateServer}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#9D4EDD] px-3 py-1.5 text-xs font-bold text-white shadow-[0_0_14px_rgba(157,78,221,0.45)] transition hover:brightness-110"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Create Hub</span>
            </button>
          </div>
        </div>
      </div>

      {/* Scrollable Explore Body */}
      <div className="w-full max-w-full min-w-0 flex-1 space-y-5 overflow-y-auto overflow-x-hidden p-3.5 sm:p-6">
        {/* Hero Header + Search + Quick Invite Join */}
        <section className="w-full min-w-0 overflow-hidden rounded-2xl border border-[#9D4EDD]/35 bg-gradient-to-br from-[#1E1B2E] via-[#171426] to-[#121218] p-4 shadow-xl sm:p-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div className="min-w-0 max-w-xl">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
                <Radio className="h-3 w-3 animate-pulse" />
                Explore Gaming Hubs &amp; Live Squads
              </div>
              <h2 className="mt-2 text-lg font-extrabold text-white sm:text-2xl">
                Find your next squad, scrim lobby, or chill music room
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-zinc-300 sm:text-sm">
                Join public servers in one tap or paste an invite code from friends to drop straight into #general.
              </p>
            </div>

            {/* Invite Code Quick-Join Bar */}
            <form
              onSubmit={(e) => void handleQuickInviteSubmit(e)}
              className="flex w-full min-w-0 flex-col gap-2 rounded-xl border border-[#9D4EDD]/30 bg-[#121218]/90 p-2.5 sm:flex-row lg:w-auto lg:min-w-[320px]"
            >
              <input
                type="text"
                value={inviteCodeInput}
                onChange={(e) => setInviteCodeInput(e.target.value)}
                placeholder="Join via Invite Code (e.g. LG-D926F5)"
                className="w-full min-w-0 flex-1 bg-transparent px-2 py-1 font-mono text-xs text-white placeholder:font-sans placeholder:text-zinc-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={joiningKey === 'quick-invite' || !inviteCodeInput.trim()}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#23A55A] px-3.5 py-1.5 text-xs font-bold text-white transition hover:brightness-110 disabled:opacity-50"
              >
                {joiningKey === 'quick-invite' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ArrowRight className="h-3.5 w-3.5" />
                )}
                1-Tap Join
              </button>
            </form>
          </div>

          {/* Search & Category Filter Pills */}
          <div className="mt-4 flex flex-col gap-3 border-t border-violet-500/15 pt-4 md:flex-row md:items-center md:justify-between">
            <div className="relative w-full min-w-0 md:max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search servers, games, or invite codes..."
                className="w-full min-w-0 rounded-xl border border-violet-500/25 bg-[#121218] py-2 pl-9 pr-8 text-xs text-white placeholder:text-zinc-500 focus:border-[#9D4EDD] focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {DISCOVER_CATEGORIES.map((cat) => {
                const active = category === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={cn(
                      'rounded-xl border px-3 py-1.5 text-xs font-semibold transition',
                      active
                        ? 'border-[#9D4EDD] bg-[#9D4EDD] text-white shadow-[0_0_12px_rgba(157,78,221,0.45)]'
                        : 'border-violet-500/20 bg-[#121218] text-zinc-300 hover:border-[#9D4EDD]/50 hover:text-white'
                    )}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          {feedback && (
            <div
              className={cn(
                'mt-3 flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs',
                feedback.type === 'err'
                  ? 'border-rose-500/35 bg-rose-500/10 text-rose-200'
                  : 'border-[#9D4EDD]/45 bg-[#9D4EDD]/15 text-[#e0aaff]'
              )}
            >
              <span>{feedback.text}</span>
              <button type="button" onClick={() => setFeedback(null)}>
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </section>

        {/* Live Open Squads Strip */}
        <section className="w-full min-w-0">
          <div className="mb-2.5 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#c77dff]">
              <Flame className="h-4 w-4 text-amber-400" />
              Live Open Squads ({liveSquadEntries.length})
            </h3>
          </div>

          {liveSquadEntries.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-violet-500/25 bg-[#1E1B2E]/60 px-4 py-4 text-xs text-zinc-400">
              No public voice squads active right now — set your status to <strong>Looking for Squad</strong> or hop into a Voice Lobby to appear here!
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {liveSquadEntries.map((entry) => (
                <div
                  key={entry.id}
                  className="flex min-w-0 items-center justify-between gap-3 rounded-2xl border border-[#9D4EDD]/30 bg-[#1E1B2E] p-3 shadow-md"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
                      <Volume2 className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-white">{entry.title}</p>
                      <p className="truncate text-[11px] text-zinc-400">{entry.subtitle}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (entry.isJoined && entry.channelId) {
                        onJoinVoiceChannel(entry.channelId, entry.serverId);
                      } else if (entry.inviteCode) {
                        void onJoinByInvite(entry.inviteCode);
                      }
                    }}
                    className="shrink-0 rounded-xl bg-[#9D4EDD] px-2.5 py-1.5 text-[11px] font-bold text-white transition hover:brightness-110"
                  >
                    {entry.isJoined ? 'Join Voice' : 'Join Hub'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Public Server Directory Grid */}
        <section className="w-full min-w-0">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-zinc-300">
              <Gamepad2 className="h-4 w-4 text-[#9D4EDD]" />
              Public Gaming Hubs ({filteredServers.length})
            </h3>
          </div>

          {filteredServers.length === 0 ? (
            <div className="rounded-2xl border border-violet-500/20 bg-[#1E1B2E] px-5 py-10 text-center text-xs text-zinc-400">
              No servers match "{searchQuery || category}". Try switching categories or creating a new hub!
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {filteredServers.map((srv) => {
                const isJoined = joinedIds.has(srv.id);
                const isJoining = joiningKey === srv.id;

                return (
                  <article
                    key={srv.id}
                    className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-[#9D4EDD]/25 bg-[#1E1B2E] shadow-lg transition hover:border-[#9D4EDD]/65"
                  >
                    {/* Banner Gradient */}
                    <div className={cn('relative h-20 w-full bg-gradient-to-br', srv.iconColor)}>
                      <span className="absolute right-3 top-3 rounded-full bg-black/55 px-2.5 py-0.5 text-[10px] font-bold text-white backdrop-blur-xs">
                        {srv.category}
                      </span>
                    </div>

                    <div className="flex flex-1 flex-col px-4 pb-4">
                      {/* Overlapping Icon */}
                      <div className="-mt-7 mb-2.5 flex items-end justify-between gap-2">
                        <div
                          className={cn(
                            'flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-4 border-[#1E1B2E] bg-gradient-to-br text-base font-extrabold text-white shadow-lg',
                            srv.iconColor
                          )}
                        >
                          {srv.iconUrl ? (
                            <img
                              src={srv.iconUrl}
                              alt={srv.name}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            srv.shortName
                          )}
                        </div>

                        {srv.isCuratedShowcase ? (
                          <span className="rounded-full border border-violet-400/35 bg-[#121218] px-2 py-0.5 text-[10px] font-semibold text-purple-200">
                            Featured Hub
                          </span>
                        ) : (
                          <span className="rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
                            {srv.inviteCode}
                          </span>
                        )}
                      </div>

                      <h4 className="truncate text-base font-bold text-white">{srv.name}</h4>
                      <p className="mt-1 line-clamp-2 min-h-[34px] text-xs leading-relaxed text-zinc-300">
                        {srv.description || 'Active MyChat community server.'}
                      </p>

                      {/* Counts + Action Footer */}
                      <div className="mt-4 flex items-center justify-between gap-2 border-t border-violet-500/15 pt-3">
                        <div className="flex items-center gap-3 text-[11px] text-zinc-400">
                          <span className="inline-flex items-center gap-1">
                            <Users className="h-3.5 w-3.5 text-[#c77dff]" />
                            {srv.memberCount} members
                          </span>
                          {srv.activeVoiceCount > 0 && (
                            <span className="inline-flex items-center gap-1 text-emerald-300">
                              <span className="h-2 w-2 rounded-full bg-emerald-400" />
                              {srv.activeVoiceCount} in voice
                            </span>
                          )}
                        </div>

                        {isJoined ? (
                          <button
                            type="button"
                            onClick={() => onOpenJoinedServer(srv.id)}
                            className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-bold text-emerald-300 transition hover:bg-emerald-500 hover:text-black"
                          >
                            Open Server
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={isJoining}
                            onClick={() => void handleServerCardAction(srv)}
                            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#9D4EDD] px-3.5 py-1.5 text-xs font-bold text-white shadow-[0_0_12px_rgba(157,78,221,0.4)] transition hover:brightness-110 disabled:opacity-60"
                          >
                            {isJoining && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                            {srv.isCuratedShowcase ? 'Preview Hub' : '1-Tap Join'}
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
