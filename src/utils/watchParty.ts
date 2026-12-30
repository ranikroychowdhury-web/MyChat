export interface WatchPartyQueueItem {
  id: string;
  videoId: string;
  title: string;
  url: string;
  addedById: string;
  addedByName: string;
  addedAt: number;
}

export interface WatchPartyState {
  queue: WatchPartyQueueItem[];
  currentIndex: number;
  isPlaying: boolean;
  playbackTimestamp: number;
  updatedAt: number;
  updatedBy: string;
}

export const INITIAL_WATCH_PARTY_STATE: WatchPartyState = {
  queue: [],
  currentIndex: 0,
  isPlaying: false,
  playbackTimestamp: 0,
  updatedAt: 0,
  updatedBy: '',
};

const YOUTUBE_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;

/**
 * Extracts a clean 11-character YouTube video ID from:
 * - youtube.com/watch?v=...
 * - music.youtube.com/watch?v=...
 * - m.youtube.com/watch?v=...
 * - youtu.be/...
 * - youtube.com/shorts/...
 * - youtube.com/live/...
 * - youtube.com/embed/...
 */
export function extractYouTubeVideoId(rawInput: string): string | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  if (YOUTUBE_ID_REGEX.test(trimmed)) {
    return trimmed;
  }

  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(withScheme);
  } catch {
    return null;
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  const segments = parsed.pathname.split('/').filter(Boolean);

  if (host === 'youtu.be') {
    const candidate = segments[0] ?? '';
    return YOUTUBE_ID_REGEX.test(candidate) ? candidate : null;
  }

  if (
    host === 'youtube.com' ||
    host === 'm.youtube.com' ||
    host === 'music.youtube.com' ||
    host === 'youtube-nocookie.com'
  ) {
    const vParam = parsed.searchParams.get('v');
    if (vParam && YOUTUBE_ID_REGEX.test(vParam)) {
      return vParam;
    }

    if (
      segments.length >= 2 &&
      ['shorts', 'embed', 'live', 'v'].includes(segments[0].toLowerCase())
    ) {
      const candidate = segments[1];
      return YOUTUBE_ID_REGEX.test(candidate) ? candidate : null;
    }
  }

  return null;
}

export function computeSyncedPositionSec(state: WatchPartyState): number {
  const base = Number.isFinite(state.playbackTimestamp) ? Math.max(0, state.playbackTimestamp) : 0;
  if (!state.isPlaying || !state.updatedAt) {
    return base;
  }
  const elapsedSec = Math.max(0, (Date.now() - state.updatedAt) / 1000);
  return base + elapsedSec;
}

export function formatVideoTimestamp(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export async function fetchYouTubeVideoTitle(videoId: string): Promise<string> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 2500);
  try {
    const url = `https://www.youtube.com/oembed?url=${encodeURIComponent(
      `https://www.youtube.com/watch?v=${videoId}`
    )}&format=json`;
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return `YouTube Track (${videoId})`;
    const data = (await res.json()) as { title?: string };
    return typeof data.title === 'string' && data.title.trim()
      ? data.title.trim()
      : `YouTube Track (${videoId})`;
  } catch {
    return `YouTube Track (${videoId})`;
  } finally {
    window.clearTimeout(timeout);
  }
}
