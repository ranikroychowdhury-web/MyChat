import { useEffect, useState } from 'react';
import { Volume2, VolumeX, Wifi, X } from 'lucide-react';
import type { UserProfile } from '../../types';
import type { UserMixPreference } from '../../utils/voiceRoomAudioMixer';
import { UserAvatar } from '../common/UserAvatar';
import { BACK_DISMISS_OVERLAY_EVENT, pushBackHistoryGuard } from '../../hooks/useAndroidBackButton';
import { cn } from '../../lib/cn';

export type NetworkTier = 'excellent' | 'fair' | 'weak';

export interface VoiceParticipantTelemetry {
  userId: string;
  displayName: string;
  userProfile?: UserProfile;
  isLocal: boolean;
  pingMs: number | null;
  tier: NetworkTier;
}

interface VoiceParticipantMixBarProps {
  participants: VoiceParticipantTelemetry[];
  mixByUserId: Record<string, UserMixPreference>;
  onChangeUserMix: (userId: string, next: UserMixPreference) => void;
}

function getTierStyles(tier: NetworkTier): {
  dotClass: string;
  textClass: string;
  labelPrefix?: string;
} {
  if (tier === 'weak') {
    return {
      dotClass: 'bg-[#EF4444] shadow-[0_0_6px_#EF4444]',
      textClass: 'text-rose-300',
      labelPrefix: 'Weak',
    };
  }
  if (tier === 'fair') {
    return {
      dotClass: 'bg-[#F59E0B] shadow-[0_0_6px_#F59E0B]',
      textClass: 'text-amber-300',
    };
  }
  return {
    dotClass: 'bg-[#22C55E] shadow-[0_0_6px_#22C55E]',
    textClass: 'text-emerald-300',
  };
}

export function VoiceParticipantMixBar({
  participants,
  mixByUserId,
  onChangeUserMix,
}: VoiceParticipantMixBarProps) {
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);

  const selectedParticipant = participants.find(
    (p) => p.userId === selectedUserId && !p.isLocal
  );

  useEffect(() => {
    if (!selectedUserId) return;
    const onBackDismiss = (e: Event) => {
      e.preventDefault();
      setSelectedUserId(null);
    };
    window.addEventListener(BACK_DISMISS_OVERLAY_EVENT, onBackDismiss);
    return () => window.removeEventListener(BACK_DISMISS_OVERLAY_EVENT, onBackDismiss);
  }, [selectedUserId]);

  if (participants.length === 0) return null;

  return (
    <div className="relative shrink-0 rounded-2xl border border-[#9D4EDD]/25 bg-[#1E1B2E] px-3 py-2.5">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#c77dff]">
          <Wifi className="h-3.5 w-3.5" />
          <span>In Voice ({participants.length})</span>
        </div>
        <span className="text-[10px] text-zinc-400">
          Tap a teammate to mix volume (0%–200%)
        </span>
      </div>

      {/* Horizontal / Wrap Participant Chips */}
      <div className="flex flex-wrap items-center gap-2">
        {participants.map((p) => {
          const tierStyle = getTierStyles(p.tier);
          const mix = mixByUserId[p.userId] ?? { volume: 100, muted: false };
          const isLocallyMuted = !p.isLocal && (mix.muted || mix.volume === 0);
          const isBoosted = !p.isLocal && !mix.muted && mix.volume > 100;
          const isSelected = selectedUserId === p.userId;

          const pingText =
            p.tier === 'weak'
              ? p.pingMs !== null
                ? `Weak (${p.pingMs}ms)`
                : 'Weak'
              : p.pingMs !== null
                ? `${p.pingMs}ms`
                : 'Live';

          const avatarUser: UserProfile = p.userProfile ?? {
            id: p.userId,
            username: p.displayName.toLowerCase(),
            displayName: p.displayName,
            tag: '#0001',
            avatarColor: 'from-violet-500 to-fuchsia-500',
            avatarInitials: p.displayName.slice(0, 2).toUpperCase() || 'MC',
            bannerColor: '#5865F2',
            status: 'online',
            bio: '',
            joinedAt: '',
          };

          return (
            <button
              key={p.userId}
              type="button"
              disabled={p.isLocal}
              onClick={() => {
                if (p.isLocal) return;
                setSelectedUserId((prev) => {
                  const next = prev === p.userId ? null : p.userId;
                  if (next) pushBackHistoryGuard('participantMix');
                  return next;
                });
              }}
              className={cn(
                'inline-flex min-h-[40px] max-w-full items-center gap-2 rounded-xl border px-2.5 py-1.5 text-left transition',
                p.isLocal
                  ? 'cursor-default border-violet-500/20 bg-[#121218]'
                  : isSelected
                    ? 'border-[#9D4EDD] bg-[#9D4EDD]/25 shadow-[0_0_14px_rgba(157,78,221,0.4)]'
                    : 'border-violet-500/25 bg-[#121218] hover:border-[#9D4EDD]/70 hover:bg-[#181428]'
              )}
              title={
                p.isLocal
                  ? 'Your local connection quality'
                  : `Adjust ${p.displayName}'s volume (${mix.volume}%)`
              }
            >
              <UserAvatar user={avatarUser} size="sm" showStatus={false} />
              <div className="flex min-w-0 flex-col">
                <div className="flex items-center gap-1.5">
                  <span className="max-w-[96px] truncate text-xs font-semibold text-white sm:max-w-[130px]">
                    {p.displayName}
                    {p.isLocal ? ' (You)' : ''}
                  </span>
                  {isLocallyMuted && (
                    <VolumeX className="h-3 w-3 shrink-0 text-rose-400" />
                  )}
                  {isBoosted && (
                    <span className="rounded bg-[#9D4EDD]/30 px-1 text-[9px] font-bold text-[#e0aaff]">
                      {mix.volume}%
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1 text-[10px]">
                  <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', tierStyle.dotClass)} />
                  <span className={cn('font-medium', tierStyle.textClass)}>{pingText}</span>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Per-User Audio Mix Popover */}
      {selectedParticipant && (() => {
        const mix = mixByUserId[selectedParticipant.userId] ?? {
          volume: 100,
          muted: false,
        };
        const effectivePct = mix.muted ? 0 : mix.volume;

        return (
          <div className="mt-2.5 rounded-2xl border border-[#9D4EDD]/55 bg-[#121218] p-3.5 shadow-[0_8px_28px_rgba(157,78,221,0.3)]">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <Volume2 className="h-4 w-4 shrink-0 text-[#c77dff]" />
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-white">
                    {selectedParticipant.displayName} • Audio Mix
                  </p>
                  <p className="text-[10px] text-zinc-400">
                    Boost quiet teammates up to 200% or mute locally
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedUserId(null)}
                className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-zinc-400 hover:bg-[#1E1B2E] hover:text-white"
                title="Close mix"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="min-w-[180px] flex-1">
                <div className="mb-1 flex items-center justify-between text-[11px]">
                  <span className="font-medium text-zinc-300">User Volume</span>
                  <span className="font-mono font-bold text-[#e0aaff]">
                    {effectivePct}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={200}
                  step={5}
                  value={mix.volume}
                  onChange={(e) => {
                    const nextVol = Number(e.target.value);
                    onChangeUserMix(selectedParticipant.userId, {
                      volume: nextVol,
                      muted: nextVol === 0 ? true : false,
                    });
                  }}
                  aria-label={`Volume for ${selectedParticipant.displayName}`}
                  className="h-2 w-full cursor-pointer accent-[#9D4EDD]"
                />
                <div className="mt-0.5 flex justify-between text-[10px] text-zinc-500">
                  <span>0%</span>
                  <span>100%</span>
                  <span>200% Boost</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  onChangeUserMix(selectedParticipant.userId, {
                    volume: mix.volume === 0 ? 100 : mix.volume,
                    muted: !mix.muted,
                  })
                }
                className={cn(
                  'inline-flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition',
                  mix.muted
                    ? 'border-rose-500/50 bg-rose-500/20 text-rose-200 hover:bg-rose-500/30'
                    : 'border-[#9D4EDD]/45 bg-[#1E1B2E] text-zinc-200 hover:border-[#9D4EDD]'
                )}
              >
                {mix.muted ? (
                  <>
                    <VolumeX className="h-3.5 w-3.5 text-rose-300" />
                    <span>Unmute</span>
                  </>
                ) : (
                  <>
                    <VolumeX className="h-3.5 w-3.5 text-zinc-400" />
                    <span>Mute Locally</span>
                  </>
                )}
              </button>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
