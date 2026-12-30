import { Coffee, Flame, Gamepad2 } from 'lucide-react';
import { GAME_STATUS_PRESETS, normalizeGameStatusState } from '../../data/gameStatus';
import type { UserProfile } from '../../types';
import { cn } from '../../lib/cn';

interface GameStatusBadgeProps {
  user: Pick<UserProfile, 'status' | 'statusState' | 'customStatus'>;
  compact?: boolean;
  showDot?: boolean;
  className?: string;
}

export function getEffectiveStatusDotClass(
  user?: Partial<Pick<UserProfile, 'status' | 'statusState'>> | null
): string {
  if (!user || user.status === 'offline') return 'bg-zinc-500';
  const normalized = normalizeGameStatusState(user.statusState, user.status);
  return GAME_STATUS_PRESETS[normalized].dotClass;
}

export function GameStatusBadge({
  user,
  compact = false,
  showDot = true,
  className,
}: GameStatusBadgeProps) {
  if (!user) return null;
  const effectiveState = normalizeGameStatusState(user.statusState, user.status);
  const preset = GAME_STATUS_PRESETS[effectiveState];
  const customText = typeof user.customStatus === 'string' ? user.customStatus.trim() : '';
  const dotClass = getEffectiveStatusDotClass(user);

  const isOffline = user.status === 'offline';
  if (isOffline && !customText) return null;

  const hasGameBadge = effectiveState !== 'online' || Boolean(customText);

  if (!hasGameBadge) {
    if (!showDot) return null;
    return (
      <span
        className={cn('inline-block h-2 w-2 shrink-0 rounded-full', dotClass, className)}
        title={preset.label}
      />
    );
  }

  return (
    <span
      className={cn(
        'inline-flex max-w-full items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-medium leading-none',
        isOffline
          ? 'border-zinc-700/50 bg-[#1E1B2E]/70 text-zinc-400'
          : effectiveState === 'online'
            ? 'border-[#9D4EDD]/30 bg-[#1E1B2E] text-zinc-200'
            : preset.badgeClass,
        className
      )}
      title={customText ? `${preset.label}: ${customText}` : preset.label}
    >
      {showDot && (
        <span
          className={cn(
            'h-1.5 w-1.5 shrink-0 rounded-full',
            dotClass,
            effectiveState === 'lfg' && !isOffline && 'animate-pulse'
          )}
        />
      )}
      {effectiveState === 'in_game' && <Gamepad2 className="h-2.5 w-2.5 shrink-0" />}
      {effectiveState === 'lfg' && <Flame className="h-2.5 w-2.5 shrink-0" />}
      {effectiveState === 'afk' && <Coffee className="h-2.5 w-2.5 shrink-0" />}
      <span className={cn('truncate', compact ? 'max-w-[115px]' : 'max-w-[170px]')}>
        {customText || preset.shortLabel}
      </span>
    </span>
  );
}
