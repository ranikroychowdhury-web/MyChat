import { useState } from 'react';
import {
  Calendar,
  Check,
  Copy,
  Gamepad2,
  Loader2,
  MessageSquare,
  Pencil,
  Shield,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import { getBannerPresentation } from '../../lib/banner';
import { cn } from '../../lib/cn';
import type { ServerRole, UserProfile } from '../../types';
import type { SquadGameUidEntry } from '../../utils/hubStorage';
import { GameStatusBadge } from '../common/GameStatusBadge';
import { ASSIGNABLE_SERVER_ROLES, getRoleUsernameClass, RoleBadge } from '../common/RoleBadge';
import { UserAvatar } from '../common/UserAvatar';

interface UserProfileCardProps {
  user: UserProfile | null;
  isCurrentUser: boolean;
  viewerRole?: ServerRole;
  savedGameUids?: SquadGameUidEntry[];
  onChangeMemberRole?: (userId: string, role: ServerRole) => Promise<void> | void;
  onClose: () => void;
  onStartDm?: (userId: string) => void;
  onInviteToVoice?: (userId: string) => Promise<void> | void;
  onOpenEditProfile?: () => void;
}

const STATUS_LABELS: Record<UserProfile['status'], string> = {
  online: 'Online',
  idle: 'Idle',
  dnd: 'Do Not Disturb',
  offline: 'Offline',
};

export function UserProfileCard({
  user,
  isCurrentUser,
  viewerRole,
  savedGameUids = [],
  onChangeMemberRole,
  onClose,
  onStartDm,
  onInviteToVoice,
  onOpenEditProfile,
}: UserProfileCardProps) {
  const [roleSaving, setRoleSaving] = useState(false);
  const [localRoleOverride, setLocalRoleOverride] = useState<ServerRole | null>(null);
  const [roleError, setRoleError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [invitingVoice, setInvitingVoice] = useState(false);

  if (!user) return null;

  const bannerFallback = getBannerPresentation(user.bannerColor);
  const cleanBannerUrl = user.bannerUrl?.trim();
  const isBotUser = user.id.startsWith('bot:');
  const displayedRole = localRoleOverride ?? user.role ?? 'Member';
  const canEditRole =
    viewerRole === 'Owner' &&
    Boolean(onChangeMemberRole) &&
    !isCurrentUser &&
    !isBotUser &&
    displayedRole !== 'Owner';

  const userVaultUids = savedGameUids.filter((item) => item.userId === user.id);
  const publicUid = user.publicGameUid?.trim() ?? '';

  const copyValue = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      // Fallback ignored on restricted WebViews
    }
    setCopiedKey(key);
    window.setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 1800);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="max-h-[90dvh] w-[92vw] max-w-sm overflow-y-auto overflow-x-hidden rounded-2xl border border-[#9D4EDD]/40 bg-[#1E1B2E] shadow-[0_14px_45px_rgba(18,18,24,0.85)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Custom Banner Header */}
        <div
          className={cn(
            'relative z-0 aspect-[5/2] w-full shrink-0 overflow-hidden',
            bannerFallback.className
          )}
          style={bannerFallback.style}
        >
          {cleanBannerUrl && (
            <img
              src={cleanBannerUrl}
              alt={`${user.displayName}'s profile banner`}
              className="h-full w-full object-cover object-center"
            />
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile card"
            className="absolute right-3 top-3 rounded-full bg-[#121218]/70 p-1.5 text-zinc-200 backdrop-blur-xs transition hover:bg-[#121218] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="px-4 pb-5 sm:px-5">
          <div className="mb-3 flex items-start justify-between gap-2 pt-2">
            <div className="relative z-20 -mt-12 shrink-0">
              <UserAvatar
                user={user}
                size="xl"
                showStatus
                className="rounded-full ring-4 ring-[#1E1B2E]"
              />
            </div>
            <span className="relative z-20 inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-[#9D4EDD]/35 bg-[#121218] px-2.5 py-1 text-[11px] font-medium text-violet-200">
              <Sparkles className="h-3 w-3 text-[#c77dff]" />
              {STATUS_LABELS[user.status]}
            </span>
          </div>

          <div className="rounded-xl border border-violet-500/20 bg-[#121218]/90 p-3.5 sm:p-4">
            {/* Identity & Badges */}
            <div className="flex flex-wrap items-center gap-1.5">
              <h3
                className={cn(
                  'text-base font-bold sm:text-lg',
                  isBotUser ? 'text-white' : getRoleUsernameClass(displayedRole)
                )}
              >
                {user.displayName}
              </h3>
              {isBotUser ? (
                <span className="inline-flex items-center rounded border border-[#9D4EDD]/75 bg-[#9D4EDD]/25 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#e0aaff] shadow-[0_0_10px_rgba(157,78,221,0.45)]">
                  BOT
                </span>
              ) : (
                <RoleBadge role={displayedRole} size="sm" />
              )}
            </div>
            <p className="text-xs text-zinc-400">
              @{user.username} <span className="text-zinc-500">{user.tag}</span>
            </p>

            {(user.customStatus || (user.statusState && user.statusState !== 'online')) && (
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5 rounded-lg border border-violet-500/20 bg-[#1E1B2E] px-2.5 py-1.5">
                <GameStatusBadge user={user} compact />
                {user.customStatus && (
                  <span className="text-xs text-violet-100">{user.customStatus}</span>
                )}
              </div>
            )}

            {/* Bio Section */}
            <div className="mt-3 border-t border-violet-500/15 pt-3">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                About Me
              </p>
              <p className="mt-1 break-words text-xs leading-relaxed text-zinc-200">
                {user.bio?.trim() || 'No bio added yet.'}
              </p>
            </div>

            {/* Saved Game UIDs Preview */}
            {(publicUid || userVaultUids.length > 0) && (
              <div className="mt-3 space-y-1.5 border-t border-violet-500/15 pt-3">
                <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[#c77dff]">
                  <Gamepad2 className="h-3 w-3" />
                  Game UIDs
                </p>

                {publicUid && (
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-[#9D4EDD]/30 bg-[#1E1B2E] px-2.5 py-1.5">
                    <span className="min-w-0 truncate font-mono text-xs font-semibold text-white">
                      {publicUid}
                    </span>
                    <button
                      type="button"
                      onClick={() => void copyValue('public-uid', publicUid)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#9D4EDD]/45 bg-[#121218] px-2 py-0.5 text-[10px] font-semibold text-[#e0aaff] transition hover:border-[#9D4EDD] hover:text-white"
                    >
                      {copiedKey === 'public-uid' ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-400" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                )}

                {userVaultUids.map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-violet-500/20 bg-[#1E1B2E] px-2.5 py-1.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-[10px] font-bold uppercase tracking-wide text-[#c77dff]">
                        {entry.game}
                        {entry.inGameName ? ` • ${entry.inGameName}` : ''}
                      </p>
                      <p className="truncate font-mono text-xs font-semibold text-white">
                        {entry.uid}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void copyValue(entry.id, entry.uid)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#9D4EDD]/45 bg-[#121218] px-2 py-0.5 text-[10px] font-semibold text-[#e0aaff] transition hover:border-[#9D4EDD] hover:text-white"
                    >
                      {copiedKey === entry.id ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-400" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                ))}
              </div>
            )}

            {user.joinedAt && (
              <div className="mt-3 flex items-center gap-1.5 text-[11px] text-zinc-400">
                <Calendar className="h-3.5 w-3.5 text-[#9D4EDD]" />
                <span>Joined {user.joinedAt}</span>
              </div>
            )}

            {canEditRole && onChangeMemberRole && (
              <div className="mt-3 border-t border-violet-500/15 pt-3">
                <label className="mb-1.5 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                  <Shield className="h-3 w-3 text-[#9D4EDD]" />
                  Assign Server Role
                  {roleSaving && (
                    <Loader2 className="ml-auto h-3 w-3 animate-spin text-[#c77dff]" />
                  )}
                </label>
                <select
                  disabled={roleSaving}
                  value={displayedRole}
                  onChange={async (e) => {
                    const nextRole = e.target.value as ServerRole;
                    setRoleSaving(true);
                    setRoleError(null);
                    try {
                      await onChangeMemberRole(user.id, nextRole);
                      setLocalRoleOverride(nextRole);
                    } catch (err) {
                      setRoleError(
                        err instanceof Error ? err.message : 'Unable to assign role.'
                      );
                    } finally {
                      setRoleSaving(false);
                    }
                  }}
                  className="w-full rounded-xl border border-[#9D4EDD]/40 bg-[#1E1B2E] px-3 py-2 text-xs font-medium text-zinc-100 focus:border-[#9D4EDD] focus:outline-none disabled:opacity-60"
                >
                  {displayedRole === 'Admin' && <option value="Admin">Admin</option>}
                  {ASSIGNABLE_SERVER_ROLES.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                {roleError && <p className="mt-1.5 text-[11px] text-rose-300">{roleError}</p>}
              </div>
            )}
          </div>

          {/* Quick Action Buttons */}
          <div className="mt-4 flex flex-wrap gap-2">
            {isCurrentUser && onOpenEditProfile && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenEditProfile();
                }}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#9D4EDD] px-4 py-2.5 text-xs font-bold text-white shadow-[0_0_16px_rgba(157,78,221,0.45)] transition hover:brightness-110"
              >
                <Pencil className="h-3.5 w-3.5" />
                Edit Profile
              </button>
            )}

            {!isCurrentUser && !isBotUser && onStartDm && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onStartDm(user.id);
                }}
                className="flex min-w-[110px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#9D4EDD] px-3.5 py-2.5 text-xs font-bold text-white shadow-[0_0_14px_rgba(157,78,221,0.4)] transition hover:brightness-110"
              >
                <MessageSquare className="h-3.5 w-3.5" />
                Send DM
              </button>
            )}

            {!isCurrentUser && !isBotUser && onInviteToVoice && (
              <button
                type="button"
                disabled={invitingVoice}
                onClick={async () => {
                  setInvitingVoice(true);
                  try {
                    await onInviteToVoice(user.id);
                    onClose();
                  } finally {
                    setInvitingVoice(false);
                  }
                }}
                className="flex min-w-[120px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#9D4EDD]/55 bg-[#121218] px-3.5 py-2.5 text-xs font-bold text-purple-100 transition hover:border-[#9D4EDD] hover:bg-[#9D4EDD]/20 disabled:opacity-60"
              >
                {invitingVoice ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Volume2 className="h-3.5 w-3.5 text-[#c77dff]" />
                )}
                Invite to Voice
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
