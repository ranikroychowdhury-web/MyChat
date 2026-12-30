import type { GameStatusState, UserStatus } from '../types';

export interface GameStatusPreset {
  state: GameStatusState;
  label: string;
  shortLabel: string;
  dotClass: string;
  badgeClass: string;
  mappedStatus: UserStatus;
}

export const GAME_STATUS_PRESETS: Record<GameStatusState, GameStatusPreset> = {
  online: {
    state: 'online',
    label: 'Online',
    shortLabel: 'Online',
    dotClass: 'bg-emerald-400',
    badgeClass: 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300',
    mappedStatus: 'online',
  },
  in_game: {
    state: 'in_game',
    label: 'In Game',
    shortLabel: 'In Game',
    dotClass: 'bg-[#9D4EDD]',
    badgeClass: 'border-[#9D4EDD]/45 bg-[#9D4EDD]/20 text-purple-200',
    mappedStatus: 'online',
  },
  lfg: {
    state: 'lfg',
    label: 'Looking for Squad',
    shortLabel: 'LFG',
    dotClass: 'bg-amber-400',
    badgeClass: 'border-amber-400/40 bg-amber-500/20 text-amber-200',
    mappedStatus: 'online',
  },
  afk: {
    state: 'afk',
    label: 'AFK',
    shortLabel: 'AFK',
    dotClass: 'bg-zinc-400',
    badgeClass: 'border-zinc-500/35 bg-zinc-500/15 text-zinc-300',
    mappedStatus: 'idle',
  },
};

export const GAME_STATUS_LIST: GameStatusPreset[] = [
  GAME_STATUS_PRESETS.online,
  GAME_STATUS_PRESETS.in_game,
  GAME_STATUS_PRESETS.lfg,
  GAME_STATUS_PRESETS.afk,
];

export const QUICK_GAME_SUGGESTIONS: string[] = [
  'Free Fire Ranked',
  'Room Code: 4829',
  'Looking for 4th',
  'BGMI Classic Squad',
];

export function normalizeGameStatusState(
  rawState?: string | null,
  fallbackUserStatus?: UserStatus
): GameStatusState {
  if (
    rawState === 'online' ||
    rawState === 'in_game' ||
    rawState === 'lfg' ||
    rawState === 'afk'
  ) {
    return rawState;
  }
  if (fallbackUserStatus === 'idle') return 'afk';
  return 'online';
}
