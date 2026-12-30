import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, Mic, Pause, Play, RotateCcw } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import {
  dataUrlToArrayBuffer,
  dataUrlToBlob,
  formatVoiceDuration,
  isValidVoiceAudioUrl,
  type VoiceMessagePayload,
} from '../../utils/voiceMessage';
import { cn } from '../../lib/cn';

interface VoiceMessageCardProps {
  payload: VoiceMessagePayload;
  fallbackAudioUrl?: string;
  storagePath?: string;
}

const DEFAULT_BARS = [
  28, 46, 72, 54, 88, 64, 42, 76, 92, 58, 44, 68, 84, 52, 36, 74, 62, 48, 80, 56, 40, 64, 46, 32,
];

export function VoiceMessageCard({
  payload,
  fallbackAudioUrl,
  storagePath,
}: VoiceMessageCardProps) {
  const resolvedStoragePath = payload.storagePath || storagePath || '';

  const baseAudioSrc = useMemo(() => {
    const fallback = isValidVoiceAudioUrl(fallbackAudioUrl) ? fallbackAudioUrl.trim() : '';
    const payloadUrl = isValidVoiceAudioUrl(payload.url) ? payload.url.trim() : '';
    // Prefer freshly signed attachment URLs over an older signed URL stored in message text
    if (fallback && !fallback.startsWith('data:')) return fallback;
    if (payloadUrl) return payloadUrl;
    if (fallback) return fallback;
    return '';
  }, [fallbackAudioUrl, payload.url]);

  const [activeRemoteUrl, setActiveRemoteUrl] = useState(baseAudioSrc);
  const [playableObjectUrl, setPlayableObjectUrl] = useState<string>('');
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoadingAudio, setIsLoadingAudio] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(payload.durationSec);
  const [playbackRate, setPlaybackRate] = useState<1 | 1.5>(1);
  const [playbackError, setPlaybackError] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const nativeAudioFailedRef = useRef(false);

  // Web Audio API fallback refs
  const webAudioCtxRef = useRef<AudioContext | null>(null);
  const webAudioBufferRef = useRef<AudioBuffer | null>(null);
  const webAudioSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const webAudioTickerRef = useRef<number | null>(null);
  const webAudioStartedAtRef = useRef<number>(0);
  const webAudioStartOffsetRef = useRef<number>(0);
  const webAudioModeRef = useRef(false);
  const rateRef = useRef<1 | 1.5>(1);

  rateRef.current = playbackRate;

  const bars = useMemo(() => {
    if (payload.waveform && payload.waveform.length >= 8) {
      return payload.waveform.slice(0, 28);
    }
    return DEFAULT_BARS;
  }, [payload.waveform]);

  const stopWebAudioPlayback = useCallback((preservePosition: boolean) => {
    if (webAudioTickerRef.current !== null) {
      window.clearInterval(webAudioTickerRef.current);
      webAudioTickerRef.current = null;
    }
    const src = webAudioSourceRef.current;
    if (src) {
      src.onended = null;
      try {
        src.stop();
      } catch {
        // Ignore already-stopped source errors
      }
      try {
        src.disconnect();
      } catch {
        // Ignore disconnect errors
      }
      webAudioSourceRef.current = null;
    }
    if (!preservePosition) {
      webAudioStartOffsetRef.current = 0;
    } else if (webAudioCtxRef.current && webAudioModeRef.current) {
      const elapsed =
        (webAudioCtxRef.current.currentTime - webAudioStartedAtRef.current) * rateRef.current;
      webAudioStartOffsetRef.current = Math.max(0, webAudioStartOffsetRef.current + elapsed);
    }
    webAudioModeRef.current = false;
  }, []);

  useEffect(() => {
    setActiveRemoteUrl(baseAudioSrc);
    nativeAudioFailedRef.current = false;
    webAudioBufferRef.current = null;
  }, [baseAudioSrc]);

  // Convert large data:audio/... URIs into in-memory Blob object URLs for Android WebView compatibility
  useEffect(() => {
    let createdObjectUrl = '';
    if (activeRemoteUrl.startsWith('data:')) {
      const blob = dataUrlToBlob(activeRemoteUrl);
      if (blob) {
        createdObjectUrl = URL.createObjectURL(blob);
        setPlayableObjectUrl(createdObjectUrl);
      } else {
        setPlayableObjectUrl(activeRemoteUrl);
      }
    } else {
      setPlayableObjectUrl(activeRemoteUrl);
    }

    return () => {
      if (createdObjectUrl) {
        URL.revokeObjectURL(createdObjectUrl);
      }
    };
  }, [activeRemoteUrl]);

  useEffect(() => {
    stopWebAudioPlayback(false);
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(payload.durationSec);
    setPlaybackError(null);
    nativeAudioFailedRef.current = false;
    webAudioBufferRef.current = null;
  }, [activeRemoteUrl, payload.durationSec, stopWebAudioPlayback]);

  useEffect(() => {
    const el = audioRef.current;
    if (el) {
      el.playbackRate = playbackRate;
    }
    if (webAudioSourceRef.current && webAudioModeRef.current) {
      webAudioSourceRef.current.playbackRate.value = playbackRate;
    }
  }, [playbackRate]);

  useEffect(() => {
    return () => {
      stopWebAudioPlayback(false);
      if (webAudioCtxRef.current && webAudioCtxRef.current.state !== 'closed') {
        void webAudioCtxRef.current.close().catch(() => undefined);
        webAudioCtxRef.current = null;
      }
    };
  }, [stopWebAudioPlayback]);

  const refreshSignedAudioUrl = useCallback(async (): Promise<string | null> => {
    if (!supabase || !resolvedStoragePath) return null;
    try {
      const { data, error } = await supabase.storage
        .from('chat-attachments')
        .createSignedUrl(resolvedStoragePath, 3600);
      if (error || !data?.signedUrl) return null;
      setActiveRemoteUrl(data.signedUrl);
      nativeAudioFailedRef.current = false;
      webAudioBufferRef.current = null;
      return data.signedUrl;
    } catch {
      return null;
    }
  }, [resolvedStoragePath]);

  const startWebAudioFromBuffer = useCallback(
    (audioBuffer: AudioBuffer, startAtSec: number) => {
      const ctx = webAudioCtxRef.current;
      if (!ctx) return;

      stopWebAudioPlayback(false);
      const safeDuration = Number.isFinite(audioBuffer.duration) && audioBuffer.duration > 0
        ? audioBuffer.duration
        : duration;
      setDuration(safeDuration);

      const safeOffset = Math.max(0, Math.min(safeDuration - 0.05, startAtSec));
      const src = ctx.createBufferSource();
      src.buffer = audioBuffer;
      src.playbackRate.value = rateRef.current;
      src.connect(ctx.destination);

      webAudioSourceRef.current = src;
      webAudioStartedAtRef.current = ctx.currentTime;
      webAudioStartOffsetRef.current = safeOffset;
      webAudioModeRef.current = true;

      src.onended = () => {
        if (webAudioSourceRef.current !== src) return;
        stopWebAudioPlayback(false);
        setIsPlaying(false);
        setCurrentTime(0);
      };

      src.start(0, safeOffset);
      setIsPlaying(true);

      webAudioTickerRef.current = window.setInterval(() => {
        const activeCtx = webAudioCtxRef.current;
        if (!activeCtx || !webAudioModeRef.current) return;
        const pos =
          webAudioStartOffsetRef.current +
          (activeCtx.currentTime - webAudioStartedAtRef.current) * rateRef.current;
        setCurrentTime(Math.min(safeDuration, pos));
      }, 50);
    },
    [duration, stopWebAudioPlayback]
  );

  const playWithWebAudioFallback = useCallback(
    async (sourceUrl: string, startAtSec: number) => {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) {
        throw new Error('Audio playback is not supported on this browser.');
      }

      if (!webAudioCtxRef.current || webAudioCtxRef.current.state === 'closed') {
        webAudioCtxRef.current = new AudioCtx();
      }
      const ctx = webAudioCtxRef.current;
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }

      if (webAudioBufferRef.current) {
        startWebAudioFromBuffer(webAudioBufferRef.current, startAtSec);
        return;
      }

      let rawArrayBuffer: ArrayBuffer | null = null;
      if (sourceUrl.startsWith('data:')) {
        rawArrayBuffer = dataUrlToArrayBuffer(sourceUrl);
      } else {
        let targetUrl = sourceUrl;
        let res = await fetch(targetUrl);
        if (!res.ok && resolvedStoragePath) {
          const freshUrl = await refreshSignedAudioUrl();
          if (freshUrl) {
            targetUrl = freshUrl;
            res = await fetch(targetUrl);
          }
        }
        if (!res.ok) {
          throw new Error(
            res.status === 400 || res.status === 403 || res.status === 404
              ? 'Voice link expired or unavailable. Tap Retry to refresh.'
              : `Unable to fetch voice clip (HTTP ${res.status}).`
          );
        }
        rawArrayBuffer = await res.arrayBuffer();
      }

      if (!rawArrayBuffer || rawArrayBuffer.byteLength === 0) {
        throw new Error('Voice clip data is empty or unavailable.');
      }

      const decoded = await ctx.decodeAudioData(rawArrayBuffer.slice(0));
      webAudioBufferRef.current = decoded;
      startWebAudioFromBuffer(decoded, startAtSec);
    },
    [refreshSignedAudioUrl, resolvedStoragePath, startWebAudioFromBuffer]
  );

  const startPlayback = useCallback(
    async (forceRefresh = false) => {
      setPlaybackError(null);
      setIsLoadingAudio(true);

      try {
        let currentUrl = activeRemoteUrl;
        if ((!currentUrl || forceRefresh) && resolvedStoragePath) {
          const fresh = await refreshSignedAudioUrl();
          if (fresh) currentUrl = fresh;
        }

        if (!currentUrl) {
          setPlaybackError('Audio clip is unavailable.');
          setIsPlaying(false);
          return;
        }

        const el = audioRef.current;
        if (el && playableObjectUrl && !nativeAudioFailedRef.current && !forceRefresh) {
          try {
            if (el.error) {
              nativeAudioFailedRef.current = true;
            } else {
              if (el.readyState === 0) {
                el.load();
              }
              el.playbackRate = playbackRate;
              await el.play();
              setIsPlaying(true);
              return;
            }
          } catch {
            nativeAudioFailedRef.current = true;
          }
        }

        await playWithWebAudioFallback(currentUrl, currentTime);
      } catch (err) {
        setIsPlaying(false);
        setPlaybackError(
          err instanceof Error
            ? err.message
            : 'Unable to play audio clip. Tap Retry to try again.'
        );
      } finally {
        setIsLoadingAudio(false);
      }
    },
    [
      activeRemoteUrl,
      currentTime,
      playableObjectUrl,
      playbackRate,
      playWithWebAudioFallback,
      refreshSignedAudioUrl,
      resolvedStoragePath,
    ]
  );

  const togglePlay = async () => {
    setPlaybackError(null);

    if (isPlaying) {
      if (webAudioModeRef.current) {
        stopWebAudioPlayback(true);
      } else if (audioRef.current) {
        audioRef.current.pause();
      }
      setIsPlaying(false);
      return;
    }

    await startPlayback(false);
  };

  const handleRetry = async () => {
    nativeAudioFailedRef.current = false;
    webAudioBufferRef.current = null;
    setCurrentTime(0);
    await startPlayback(true);
  };

  const progressRatio = duration > 0 ? Math.min(1, Math.max(0, currentTime / duration)) : 0;

  const handleSeekBar = (clientX: number, rect: DOMRect) => {
    if (duration <= 0 || rect.width <= 0) return;
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    const targetSec = ratio * duration;
    setCurrentTime(targetSec);

    if (webAudioModeRef.current && webAudioBufferRef.current) {
      if (isPlaying) {
        startWebAudioFromBuffer(webAudioBufferRef.current, targetSec);
      } else {
        webAudioStartOffsetRef.current = targetSec;
      }
      return;
    }

    const el = audioRef.current;
    if (el) {
      el.currentTime = targetSec;
    }
  };

  return (
    <div className="mt-1.5 w-full min-w-0 max-w-sm overflow-hidden rounded-2xl border border-[#9D4EDD]/40 bg-[#1E1B2E] p-3 shadow-lg">
      {playableObjectUrl && (
        <audio
          ref={audioRef}
          src={playableObjectUrl}
          preload="metadata"
          onLoadedMetadata={(e) => {
            const d = e.currentTarget.duration;
            if (Number.isFinite(d) && d > 0) {
              setDuration(d);
            }
          }}
          onTimeUpdate={(e) => {
            if (!webAudioModeRef.current) {
              setCurrentTime(e.currentTarget.currentTime);
            }
          }}
          onEnded={() => {
            if (!webAudioModeRef.current) {
              setIsPlaying(false);
              setCurrentTime(0);
            }
          }}
          onError={() => {
            nativeAudioFailedRef.current = true;
            if (!webAudioModeRef.current) {
              setIsPlaying(false);
            }
          }}
        />
      )}

      <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
        <button
          type="button"
          onClick={() => void togglePlay()}
          disabled={isLoadingAudio}
          className={cn(
            'flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#9D4EDD] text-white transition hover:brightness-110 active:scale-95 disabled:opacity-75',
            isPlaying && 'ring-4 ring-[#9D4EDD]/35 shadow-[0_0_16px_rgba(157,78,221,0.65)]'
          )}
          aria-label={isPlaying ? 'Pause voice message' : 'Play voice message'}
        >
          {isLoadingAudio ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : isPlaying ? (
            <Pause className="h-4 w-4 fill-current" />
          ) : (
            <Play className="ml-0.5 h-4 w-4 fill-current" />
          )}
        </button>

        <div className="min-w-0 flex-1">
          {/* Interactive Waveform / Progress Bar */}
          <div
            role="slider"
            tabIndex={0}
            aria-label="Voice message progress"
            aria-valuemin={0}
            aria-valuemax={Math.round(duration)}
            aria-valuenow={Math.round(currentTime)}
            onClick={(e) => {
              handleSeekBar(e.clientX, e.currentTarget.getBoundingClientRect());
            }}
            onKeyDown={(e) => {
              const delta = e.key === 'ArrowRight' ? 2 : e.key === 'ArrowLeft' ? -2 : 0;
              if (delta === 0) return;
              const next = Math.max(0, Math.min(duration, currentTime + delta));
              setCurrentTime(next);
              if (webAudioModeRef.current && webAudioBufferRef.current) {
                if (isPlaying) {
                  startWebAudioFromBuffer(webAudioBufferRef.current, next);
                } else {
                  webAudioStartOffsetRef.current = next;
                }
              } else if (audioRef.current) {
                audioRef.current.currentTime = next;
              }
            }}
            className="flex h-7 w-full min-w-0 flex-1 cursor-pointer items-center gap-0.5 overflow-hidden select-none sm:gap-1"
          >
            {bars.map((heightPct, idx) => {
              const barRatio = (idx + 0.5) / bars.length;
              const isFilled = barRatio <= progressRatio;
              return (
                <span
                  key={idx}
                  className={cn(
                    'min-w-0 flex-1 rounded-full transition-colors duration-100',
                    isFilled ? 'bg-[#c77dff]' : 'bg-[#121218] hover:bg-violet-500/40'
                  )}
                  style={{ height: `${Math.max(20, Math.min(100, heightPct))}%` }}
                />
              );
            })}
          </div>

          <div className="mt-1 flex items-center justify-between text-[11px]">
            <span className="inline-flex items-center gap-1 font-medium text-zinc-300">
              <Mic className="h-3 w-3 text-[#9D4EDD]" />
              {isPlaying ? formatVoiceDuration(currentTime) : formatVoiceDuration(duration)}
              <span className="text-zinc-500">
                {isPlaying ? ` / ${formatVoiceDuration(duration)}` : ''}
              </span>
            </span>

            <button
              type="button"
              onClick={() => setPlaybackRate((r) => (r === 1 ? 1.5 : 1))}
              className="rounded-md border border-[#9D4EDD]/40 bg-[#121218] px-1.5 py-0.5 text-[10px] font-bold text-purple-200 transition hover:border-[#9D4EDD] hover:text-white"
              title="Toggle playback speed"
            >
              {playbackRate}x
            </button>
          </div>
        </div>
      </div>

      {playbackError && (
        <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-rose-500/25 bg-rose-500/10 px-2.5 py-1.5 text-[11px] text-rose-200">
          <span className="min-w-0 flex-1 break-words">{playbackError}</span>
          <button
            type="button"
            onClick={() => void handleRetry()}
            className="inline-flex shrink-0 items-center gap-1 rounded-md border border-rose-400/35 bg-[#121218] px-2 py-0.5 text-[10px] font-semibold text-white transition hover:bg-rose-500/25"
          >
            <RotateCcw className="h-3 w-3" />
            Retry
          </button>
        </div>
      )}
    </div>
  );
}
