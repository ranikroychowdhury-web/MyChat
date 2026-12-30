import { Volume2, VolumeX, X } from 'lucide-react';
import {
  SOUNDBOARD_ITEMS,
  type SoundboardItem,
  type SoundboardSoundId,
} from '../../utils/soundboardAudio';
import { cn } from '../../lib/cn';

interface SoundboardProps {
  open: boolean;
  muted: boolean;
  cooldownsById: Partial<Record<SoundboardSoundId, number>>;
  onToggleMute: () => void;
  onTriggerSound: (item: SoundboardItem) => void;
  onClose: () => void;
}

export function Soundboard({
  open,
  muted,
  cooldownsById,
  onToggleMute,
  onTriggerSound,
  onClose,
}: SoundboardProps) {
  if (!open) return null;

  return (
    <section className="w-full max-w-full min-w-0 shrink-0 overflow-hidden rounded-2xl border border-[#9D4EDD]/40 bg-[#1E1B2E] p-3 shadow-[0_-4px_28px_rgba(157,78,221,0.2)]">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#9D4EDD]/25 text-[#e0aaff]">
            <Volume2 className="h-3.5 w-3.5" />
          </div>
          <div className="min-w-0">
            <h3 className="truncate text-xs font-bold text-white sm:text-sm">
              Lobby Soundboard
            </h3>
            <p className="truncate text-[10px] text-zinc-400">
              Synced live across voice call • 3s cooldown
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleMute}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition',
              muted
                ? 'border-rose-500/50 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25'
                : 'border-[#9D4EDD]/40 bg-[#121218] text-purple-100 hover:border-[#9D4EDD] hover:text-white'
            )}
            title={muted ? 'Unmute Soundboard audio' : 'Mute Soundboard effects locally'}
          >
            {muted ? (
              <VolumeX className="h-3.5 w-3.5 text-rose-300" />
            ) : (
              <Volume2 className="h-3.5 w-3.5 text-[#c77dff]" />
            )}
            <span>{muted ? 'Soundboard Muted' : 'Mute Soundboard'}</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Soundboard"
            className="rounded-lg p-1 text-zinc-400 transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="grid max-h-48 w-full max-w-full grid-cols-3 gap-2 overflow-y-auto overflow-x-hidden sm:grid-cols-6">
        {SOUNDBOARD_ITEMS.map((item) => {
          const cooldownSec = cooldownsById[item.id] ?? 0;
          const isLocked = cooldownSec > 0;

          return (
            <button
              key={item.id}
              type="button"
              disabled={isLocked}
              onClick={() => onTriggerSound(item)}
              className={cn(
                'relative flex min-w-0 flex-col items-center justify-center gap-1 rounded-xl border px-2 py-2.5 text-center transition active:scale-[0.97]',
                isLocked
                  ? 'cursor-not-allowed border-white/10 bg-[#121218]/90 text-zinc-500 opacity-75'
                  : item.buttonClass
              )}
              style={
                !isLocked
                  ? { boxShadow: `0 0 14px ${item.accentHex}22` }
                  : undefined
              }
            >
              <span className="text-lg leading-none" aria-hidden="true">
                {item.emoji}
              </span>
              <span className="w-full truncate text-[11px] font-bold leading-tight">
                {item.label}
              </span>
              <span className="w-full truncate text-[9px] text-zinc-400">
                {isLocked ? `Wait ${cooldownSec}s` : item.subtitle}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
