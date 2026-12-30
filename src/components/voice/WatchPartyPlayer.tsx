import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Headphones,
  ListMusic,
  Maximize2,
  Minimize2,
  Music,
  Pause,
  Play,
  Plus,
  RotateCcw,
  SkipForward,
  Trash2,
  Tv,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  computeSyncedPositionSec,
  extractYouTubeVideoId,
  fetchYouTubeVideoTitle,
  formatVideoTimestamp,
  type WatchPartyQueueItem,
  type WatchPartyState,
} from '../../utils/watchParty';
import { cn } from '../../lib/cn';

interface YTPlayerInstance {
  playVideo?: () => void;
  pauseVideo?: () => void;
  seekTo?: (seconds: number, allowSeekAhead?: boolean) => void;
  setVolume?: (volume: number) => void;
  mute?: () => void;
  unMute?: () => void;
  getCurrentTime?: () => number;
  getPlayerState?: () => number;
  destroy?: () => void;
}

interface YTGlobal {
  Player?: new (
    elementId: string,
    options: {
      events?: {
        onReady?: (ev: { target: YTPlayerInstance }) => void;
        onStateChange?: (ev: { data: number; target: YTPlayerInstance }) => void;
        onError?: (ev: { data: number }) => void;
      };
    }
  ) => YTPlayerInstance;
}

let ytApiPromise: Promise<void> | null = null;

function ensureYouTubeIframeApi(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  const win = window as unknown as {
    YT?: YTGlobal;
    onYouTubeIframeAPIReady?: () => void;
  };
  if (win.YT?.Player) return Promise.resolve();
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise<void>((resolve) => {
    const prevReady = win.onYouTubeIframeAPIReady;
    win.onYouTubeIframeAPIReady = () => {
      try {
        prevReady?.();
      } catch {
        // Ignore chained callback error
      }
      resolve();
    };

    if (!document.querySelector('script[src*="youtube.com/iframe_api"]')) {
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      tag.async = true;
      tag.onerror = () => resolve();
      document.head.appendChild(tag);
    }

    // Timeout safety so slow/blocked script loads never hang UI
    window.setTimeout(resolve, 3500);
  });

  return ytApiPromise;
}

interface WatchPartyPlayerProps {
  state: WatchPartyState;
  currentUserId: string;
  currentUserName: string;
  onBroadcastState: (nextState: WatchPartyState) => void;
  onCloseDrawer: () => void;
}

export function WatchPartyPlayer({
  state,
  currentUserId,
  currentUserName,
  onBroadcastState,
  onCloseDrawer,
}: WatchPartyPlayerProps) {
  const iframeDomId = useId().replace(/:/g, '_');
  const currentItem: WatchPartyQueueItem | undefined =
    state.queue[state.currentIndex] ?? state.queue[0];

  const [urlInput, setUrlInput] = useState('');
  const [addingTrack, setAddingTrack] = useState(false);
  const [urlError, setUrlError] = useState<string | null>(null);
  const [embedError, setEmbedError] = useState<string | null>(null);
  const [miniMode, setMiniMode] = useState(false);
  const [queueExpanded, setQueueExpanded] = useState(true);
  const [localVolume, setLocalVolume] = useState<number>(65);
  const [localMuted, setLocalMuted] = useState(false);
  const [displayTimeSec, setDisplayTimeSec] = useState<number>(() =>
    computeSyncedPositionSec(state)
  );

  const ytPlayerRef = useRef<YTPlayerInstance | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;
  const suppressProgrammaticUntilRef = useRef<number>(0);
  const localVolumeRef = useRef(localVolume);
  localVolumeRef.current = localVolume;
  const localMutedRef = useRef(localMuted);
  localMutedRef.current = localMuted;
  const onBroadcastRef = useRef(onBroadcastState);
  onBroadcastRef.current = onBroadcastState;

  // Keep a smooth local clock ticker when playing
  useEffect(() => {
    setDisplayTimeSec(computeSyncedPositionSec(state));
    if (!state.isPlaying || !currentItem) return;

    const timer = window.setInterval(() => {
      const playerTime = ytPlayerRef.current?.getCurrentTime?.();
      if (typeof playerTime === 'number' && Number.isFinite(playerTime)) {
        setDisplayTimeSec(playerTime);
      } else {
        setDisplayTimeSec(computeSyncedPositionSec(stateRef.current));
      }
    }, 500);

    return () => window.clearInterval(timer);
  }, [state, currentItem]);

  const advanceToNextOrStop = () => {
    const cur = stateRef.current;
    if (cur.queue.length === 0) return;

    if (cur.currentIndex + 1 < cur.queue.length) {
      onBroadcastRef.current({
        ...cur,
        currentIndex: cur.currentIndex + 1,
        isPlaying: true,
        playbackTimestamp: 0,
        updatedAt: Date.now(),
        updatedBy: currentUserName,
      });
    } else {
      onBroadcastRef.current({
        ...cur,
        isPlaying: false,
        playbackTimestamp: 0,
        updatedAt: Date.now(),
        updatedBy: currentUserName,
      });
    }
  };

  // Mount / bind YouTube IFrame API whenever the active video changes
  useEffect(() => {
    setEmbedError(null);
    if (!currentItem?.videoId) {
      try {
        ytPlayerRef.current?.destroy?.();
      } catch {
        // Ignore cleanup errors
      }
      ytPlayerRef.current = null;
      return;
    }

    let cancelled = false;
    const playerId = `yt-watchparty-${iframeDomId}`;

    void ensureYouTubeIframeApi().then(() => {
      if (cancelled) return;
      const win = window as unknown as { YT?: YTGlobal };
      if (!win.YT?.Player) return;
      const el = document.getElementById(playerId);
      if (!el) return;

      try {
        ytPlayerRef.current?.destroy?.();
      } catch {
        // Ignore previous player cleanup
      }

      try {
        ytPlayerRef.current = new win.YT.Player(playerId, {
          events: {
            onReady: (ev) => {
              if (cancelled) return;
              const p = ev.target;
              suppressProgrammaticUntilRef.current = Date.now() + 1200;
              try {
                if (localMutedRef.current) p.mute?.();
                else {
                  p.unMute?.();
                  p.setVolume?.(localVolumeRef.current);
                }
                const targetPos = computeSyncedPositionSec(stateRef.current);
                if (targetPos > 1) {
                  p.seekTo?.(targetPos, true);
                }
                if (stateRef.current.isPlaying) {
                  p.playVideo?.();
                } else {
                  p.pauseVideo?.();
                }
              } catch {
                // Ignore initial YouTube readiness errors
              }
            },
            onStateChange: (ev) => {
              if (cancelled) return;
              // 0 === YT.PlayerState.ENDED
              if (ev.data === 0) {
                advanceToNextOrStop();
                return;
              }
              // Allow ignoring echo immediately after programmatic sync
              if (Date.now() < suppressProgrammaticUntilRef.current) {
                return;
              }
            },
            onError: (ev) => {
              if (cancelled) return;
              const code = ev?.data;
              if (code === 101 || code === 150) {
                setEmbedError(
                  'This YouTube video blocks embedded playback. Try another link or Skip Next.'
                );
              } else {
                setEmbedError(
                  'Unable to load this YouTube video (unavailable or restricted). Try another URL.'
                );
              }
            },
          },
        });
      } catch {
        // Fallback: iframe still works standalone even if YT wrapper throws
      }
    });

    return () => {
      cancelled = true;
      try {
        ytPlayerRef.current?.destroy?.();
      } catch {
        // Ignore destroy errors
      }
      ytPlayerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentItem?.videoId, iframeDomId]);

  // Sync play/pause & timestamp drift from remote updates
  useEffect(() => {
    const p = ytPlayerRef.current;
    if (!p || !currentItem) return;

    suppressProgrammaticUntilRef.current = Date.now() + 900;
    const targetSec = computeSyncedPositionSec(state);
    try {
      const currentPos = p.getCurrentTime?.() ?? targetSec;
      if (Math.abs(currentPos - targetSec) > 2.2) {
        p.seekTo?.(targetSec, true);
      }
      if (state.isPlaying) {
        p.playVideo?.();
      } else {
        p.pauseVideo?.();
      }
    } catch {
      // Ignore sync edge errors while iframe initializes
    }
  }, [state.isPlaying, state.playbackTimestamp, state.updatedAt, currentItem]);

  // Apply local volume / mute independently of voice teammates
  useEffect(() => {
    const p = ytPlayerRef.current;
    if (!p) return;
    try {
      if (localMuted || localVolume <= 0) {
        p.mute?.();
      } else {
        p.unMute?.();
        p.setVolume?.(localVolume);
      }
    } catch {
      // Ignore volume sync errors before ready
    }
  }, [localVolume, localMuted]);

  const handleAddUrl = async (e: FormEvent) => {
    e.preventDefault();
    setUrlError(null);
    const trimmed = urlInput.trim();
    if (!trimmed) return;

    const videoId = extractYouTubeVideoId(trimmed);
    if (!videoId) {
      setUrlError(
        'Invalid YouTube link. Paste youtube.com/watch?v=..., youtu.be/..., shorts/..., or music.youtube.com links.'
      );
      return;
    }

    setAddingTrack(true);
    try {
      const title = await fetchYouTubeVideoTitle(videoId);
      const newItem: WatchPartyQueueItem = {
        id: `wp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        videoId,
        title,
        url: `https://www.youtube.com/watch?v=${videoId}`,
        addedById: currentUserId,
        addedByName: currentUserName,
        addedAt: Date.now(),
      };

      const nextQueue = [...state.queue, newItem];
      const wasEmpty = state.queue.length === 0;

      onBroadcastState({
        queue: nextQueue,
        currentIndex: wasEmpty ? 0 : state.currentIndex,
        isPlaying: wasEmpty ? true : state.isPlaying,
        playbackTimestamp: wasEmpty ? 0 : computeSyncedPositionSec(state),
        updatedAt: Date.now(),
        updatedBy: currentUserName,
      });

      setUrlInput('');
      setEmbedError(null);
    } finally {
      setAddingTrack(false);
    }
  };

  const handleTogglePlayPause = () => {
    if (!currentItem) return;
    const livePos = ytPlayerRef.current?.getCurrentTime?.() ?? computeSyncedPositionSec(state);
    onBroadcastState({
      ...state,
      isPlaying: !state.isPlaying,
      playbackTimestamp: Number.isFinite(livePos) ? Math.max(0, livePos) : 0,
      updatedAt: Date.now(),
      updatedBy: currentUserName,
    });
  };

  const handleRestart = () => {
    if (!currentItem) return;
    ytPlayerRef.current?.seekTo?.(0, true);
    setDisplayTimeSec(0);
    onBroadcastState({
      ...state,
      isPlaying: true,
      playbackTimestamp: 0,
      updatedAt: Date.now(),
      updatedBy: currentUserName,
    });
  };

  const handleSkipNext = () => {
    if (state.queue.length === 0) return;
    if (state.currentIndex + 1 < state.queue.length) {
      onBroadcastState({
        ...state,
        currentIndex: state.currentIndex + 1,
        isPlaying: true,
        playbackTimestamp: 0,
        updatedAt: Date.now(),
        updatedBy: currentUserName,
      });
    } else {
      handleRestart();
    }
  };

  const handlePlayIndex = (index: number) => {
    if (index < 0 || index >= state.queue.length) return;
    onBroadcastState({
      ...state,
      currentIndex: index,
      isPlaying: true,
      playbackTimestamp: 0,
      updatedAt: Date.now(),
      updatedBy: currentUserName,
    });
  };

  const handleRemoveIndex = (index: number) => {
    const nextQueue = state.queue.filter((_, idx) => idx !== index);
    if (nextQueue.length === 0) {
      onBroadcastState({
        queue: [],
        currentIndex: 0,
        isPlaying: false,
        playbackTimestamp: 0,
        updatedAt: Date.now(),
        updatedBy: currentUserName,
      });
      return;
    }

    let nextIndex = state.currentIndex;
    let nextTs = computeSyncedPositionSec(state);
    let nextPlaying = state.isPlaying;

    if (index < state.currentIndex) {
      nextIndex = Math.max(0, state.currentIndex - 1);
    } else if (index === state.currentIndex) {
      nextIndex = Math.min(index, nextQueue.length - 1);
      nextTs = 0;
      nextPlaying = true;
    }

    onBroadcastState({
      queue: nextQueue,
      currentIndex: nextIndex,
      isPlaying: nextPlaying,
      playbackTimestamp: nextTs,
      updatedAt: Date.now(),
      updatedBy: currentUserName,
    });
  };

  const originParam =
    typeof window !== 'undefined' ? `&origin=${encodeURIComponent(window.location.origin)}` : '';
  const embedSrc = currentItem
    ? `https://www.youtube-nocookie.com/embed/${currentItem.videoId}?enablejsapi=1&playsinline=1&rel=0&modestbranding=1${originParam}`
    : '';

  return (
    <div className="flex w-full min-w-0 shrink-0 flex-col gap-2.5 overflow-hidden rounded-2xl border border-[#9D4EDD]/40 bg-[#1E1B2E] p-3 shadow-[0_8px_28px_rgba(0,0,0,0.45)] max-h-[46vh] overflow-y-auto sm:max-h-[54vh]">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#9D4EDD]/25 text-[#e0aaff]">
            <Tv className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h3 className="truncate text-xs font-bold text-white sm:text-sm">
                Watch Party &amp; Music Queue
              </h3>
              {currentItem && (
                <span className="shrink-0 rounded-full border border-[#9D4EDD]/60 bg-[#9D4EDD]/25 px-1.5 py-0.5 text-[9px] font-bold uppercase text-[#e0aaff]">
                  {state.isPlaying ? 'Playing' : 'Paused'}
                </span>
              )}
            </div>
            <p className="truncate text-[10px] text-zinc-400">
              {currentItem
                ? `${currentItem.title} • Added by ${currentItem.addedByName}`
                : 'Paste a YouTube or YouTube Music link to watch together'}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {currentItem && (
            <button
              type="button"
              onClick={() => setMiniMode((v) => !v)}
              title={miniMode ? 'Expand Video Player' : 'Audio Only / Mini Bar'}
              className="inline-flex items-center gap-1 rounded-lg border border-[#9D4EDD]/40 bg-[#121218] px-2 py-1 text-[10px] font-semibold text-purple-200 transition hover:border-[#9D4EDD] hover:text-white"
            >
              {miniMode ? (
                <>
                  <Maximize2 className="h-3 w-3" />
                  <span className="hidden sm:inline">Video</span>
                </>
              ) : (
                <>
                  <Headphones className="h-3 w-3" />
                  <span className="hidden sm:inline">Audio Only</span>
                </>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={onCloseDrawer}
            aria-label="Hide Watch Party panel"
            className="rounded-lg p-1 text-zinc-400 transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Add YouTube URL Bar */}
      <form onSubmit={(e) => void handleAddUrl(e)} className="flex min-w-0 gap-2">
        <input
          type="text"
          value={urlInput}
          onChange={(e) => {
            setUrlInput(e.target.value);
            if (urlError) setUrlError(null);
          }}
          placeholder="Paste YouTube link (watch, shorts, youtu.be, music)..."
          className="w-full min-w-0 flex-1 rounded-xl border border-violet-500/30 bg-[#121218] px-3 py-1.5 text-xs text-white placeholder:text-zinc-500 focus:border-[#9D4EDD] focus:outline-none"
        />
        <button
          type="submit"
          disabled={addingTrack || !urlInput.trim()}
          className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-[#9D4EDD] px-3 py-1.5 text-xs font-bold text-white shadow-[0_0_14px_rgba(157,78,221,0.45)] transition hover:brightness-110 disabled:opacity-50"
        >
          <Plus className="h-3.5 w-3.5" />
          {state.queue.length === 0 ? 'Play' : 'Add'}
        </button>
      </form>

      {urlError && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-1.5 text-[11px] text-rose-200">
          <span>{urlError}</span>
          <button type="button" onClick={() => setUrlError(null)}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {embedError && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-1.5 text-[11px] text-amber-200">
          <span className="flex items-center gap-1.5">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-400" />
            {embedError}
          </span>
          <button type="button" onClick={() => setEmbedError(null)}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Embedded YouTube Player (stays mounted cleanly in Mini Mode so audio keeps playing!) */}
      {currentItem && (
        <div
          className={cn(
            'overflow-hidden rounded-xl border border-violet-500/25 bg-[#121218]',
            miniMode
              ? 'pointer-events-none h-0 w-0 border-0 opacity-0'
              : 'relative aspect-video max-h-48 w-full sm:max-h-60'
          )}
        >
          <iframe
            id={`yt-watchparty-${iframeDomId}`}
            src={embedSrc}
            title={currentItem.title}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            className="h-full w-full border-0"
          />
        </div>
      )}

      {/* Audio-Only Mini Bar Card */}
      {currentItem && miniMode && (
        <div className="flex items-center justify-between gap-2.5 rounded-xl border border-[#9D4EDD]/40 bg-[#121218] px-3 py-2">
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#9D4EDD]/25 text-[#c77dff]">
              <Music className={cn('h-4 w-4', state.isPlaying && 'animate-pulse')} />
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-white">{currentItem.title}</p>
              <p className="truncate text-[10px] text-zinc-400">
                Audio Only • {formatVideoTimestamp(displayTimeSec)} • Added by{' '}
                {currentItem.addedByName}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMiniMode(false)}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#1E1B2E] px-2 py-1 text-[10px] font-semibold text-purple-200 hover:text-white"
          >
            <Minimize2 className="h-3 w-3 rotate-45" />
            Show Video
          </button>
        </div>
      )}

      {/* Shared Transport Controls + Independent Local Player Volume */}
      {currentItem && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-violet-500/20 bg-[#121218] px-2.5 py-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleTogglePlayPause}
              className="inline-flex items-center gap-1 rounded-lg bg-[#9D4EDD] px-2.5 py-1 text-xs font-bold text-white transition hover:brightness-110"
            >
              {state.isPlaying ? (
                <>
                  <Pause className="h-3.5 w-3.5 fill-current" />
                  Pause
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5 fill-current" />
                  Play
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleRestart}
              title="Restart track for everyone"
              className="inline-flex items-center gap-1 rounded-lg border border-violet-500/25 bg-[#1E1B2E] px-2 py-1 text-xs font-semibold text-zinc-200 transition hover:border-[#9D4EDD] hover:text-white"
            >
              <RotateCcw className="h-3 w-3" />
              <span className="hidden sm:inline">Restart</span>
            </button>

            <button
              type="button"
              onClick={handleSkipNext}
              disabled={state.queue.length <= 1}
              title="Skip to next track"
              className="inline-flex items-center gap-1 rounded-lg border border-violet-500/25 bg-[#1E1B2E] px-2 py-1 text-xs font-semibold text-zinc-200 transition hover:border-[#9D4EDD] hover:text-white disabled:opacity-40"
            >
              <SkipForward className="h-3.5 w-3.5" />
              Skip
            </button>

            <span className="ml-1 font-mono text-[11px] text-zinc-400">
              {formatVideoTimestamp(displayTimeSec)}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setLocalMuted((m) => !m)}
              title="Mute/Unmute player locally (does not affect voice chat)"
              className="rounded-lg p-1 text-zinc-300 hover:bg-white/10 hover:text-white"
            >
              {localMuted || localVolume === 0 ? (
                <VolumeX className="h-3.5 w-3.5 text-rose-400" />
              ) : (
                <Volume2 className="h-3.5 w-3.5 text-[#c77dff]" />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={100}
              value={localMuted ? 0 : localVolume}
              onChange={(e) => {
                const next = Number(e.target.value);
                setLocalVolume(next);
                if (next > 0 && localMuted) setLocalMuted(false);
              }}
              aria-label="Local Watch Party Volume"
              className="h-1.5 w-20 cursor-pointer accent-[#9D4EDD]"
            />
            <span className="w-8 text-right font-mono text-[10px] text-zinc-400">
              {localMuted ? '0%' : `${localVolume}%`}
            </span>
          </div>
        </div>
      )}

      {/* Up Next Queue List */}
      {state.queue.length > 0 && (
        <div className="rounded-xl border border-violet-500/20 bg-[#121218] p-2">
          <button
            type="button"
            onClick={() => setQueueExpanded((v) => !v)}
            className="flex w-full items-center justify-between px-1 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#c77dff]"
          >
            <span className="inline-flex items-center gap-1.5">
              <ListMusic className="h-3.5 w-3.5" />
              Up Next Queue ({state.queue.length})
            </span>
            {queueExpanded ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>

          {queueExpanded && (
            <div className="mt-1.5 max-h-28 space-y-1 overflow-y-auto pr-0.5">
              {state.queue.map((item, idx) => {
                const isCurrent = idx === state.currentIndex;
                return (
                  <div
                    key={item.id}
                    className={cn(
                      'flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-xs transition',
                      isCurrent
                        ? 'border border-[#9D4EDD]/50 bg-[#9D4EDD]/20 text-white'
                        : 'bg-[#1E1B2E]/60 text-zinc-300 hover:bg-[#1E1B2E]'
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => handlePlayIndex(idx)}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    >
                      <span className="shrink-0 font-mono text-[10px] font-bold text-[#c77dff]">
                        {isCurrent ? '▶' : `${idx + 1}.`}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold">{item.title}</p>
                        <p className="truncate text-[10px] text-zinc-400">
                          Added by {item.addedByName}
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleRemoveIndex(idx)}
                      title="Remove from queue"
                      className="shrink-0 rounded p-1 text-zinc-400 transition hover:bg-rose-500/20 hover:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
