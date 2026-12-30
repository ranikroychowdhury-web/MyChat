import type { GameStatusState } from '../types';

export const SQUAD_PING_PREFIX = '[SQUAD_PING:';
export const SQUAD_PING_COOLDOWN_MS = 60_000;

export interface SquadPingPayload {
  id: string;
  hostUserId: string;
  hostName: string;
  voiceChannelId: string;
  voiceChannelName: string;
  serverId: string;
  serverName: string;
  statusState?: GameStatusState;
  customStatus?: string;
  note?: string;
  createdAt: string;
}

export function formatSquadPingMessage(payload: SquadPingPayload): string {
  return `${SQUAD_PING_PREFIX}${JSON.stringify(payload)}]`;
}

export function parseSquadPingMessage(content?: string | null): SquadPingPayload | null {
  if (typeof content !== 'string') return null;
  const trimmed = content.trim();
  if (!trimmed.startsWith(SQUAD_PING_PREFIX) || !trimmed.endsWith(']')) {
    return null;
  }
  try {
    const json = trimmed.slice(SQUAD_PING_PREFIX.length, -1);
    const parsed = JSON.parse(json) as Partial<SquadPingPayload>;
    if (!parsed || !parsed.voiceChannelId || !parsed.hostName) {
      return null;
    }
    return {
      id: parsed.id || `${parsed.hostUserId ?? 'host'}-${parsed.createdAt ?? ''}`,
      hostUserId: parsed.hostUserId || '',
      hostName: parsed.hostName,
      voiceChannelId: parsed.voiceChannelId,
      voiceChannelName: parsed.voiceChannelName || 'Voice Lobby',
      serverId: parsed.serverId || '',
      serverName: parsed.serverName || 'MyChat Server',
      statusState: parsed.statusState,
      customStatus: parsed.customStatus,
      note: parsed.note,
      createdAt: parsed.createdAt || new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function getRemainingSquadCooldownSeconds(userId: string): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = window.localStorage.getItem(`mychat_squad_ping_ts_${userId}`);
    if (!raw) return 0;
    const lastTs = Number(raw);
    if (Number.isNaN(lastTs) || lastTs <= 0) return 0;
    const remainingMs = SQUAD_PING_COOLDOWN_MS - (Date.now() - lastTs);
    return remainingMs > 0 ? Math.ceil(remainingMs / 1000) : 0;
  } catch {
    return 0;
  }
}

export function markSquadPingSentTimestamp(userId: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`mychat_squad_ping_ts_${userId}`, String(Date.now()));
  } catch {
    // Ignore storage errors
  }
}
