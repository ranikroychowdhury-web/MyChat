import { useState } from 'react';
import {
  Bot,
  ChevronDown,
  Loader2,
  MessageSquare,
  Shield,
  User as UserIcon,
  X,
} from 'lucide-react';
import { SERVER_BOTS, botToUserProfile } from '../../data/serverBots';
import type { ServerRole, UserProfile } from '../../types';
import { GameStatusBadge } from '../common/GameStatusBadge';
import {
  ASSIGNABLE_SERVER_ROLES,
  getRolePriority,
  getRoleUsernameClass,
  RoleBadge,
} from '../common/RoleBadge';
import { UserAvatar } from '../common/UserAvatar';
import { cn } from '../../lib/cn';

interface MemberListProps {
  members: UserProfile[];
  currentUserId?: string;
  myRole?: ServerRole;
  onChangeMemberRole?: (userId: string, role: ServerRole) => Promise<void> | void;
  onStartDm?: (userId: string) => void;
  onViewProfile?: (user: UserProfile) => void;
  mobileDrawer?: boolean;
  onCloseMobile?: () => void;
}

export function MemberList({
  members,
  currentUserId,
  myRole = 'Member',
  onChangeMemberRole,
  onStartDm,
  onViewProfile,
  mobileDrawer = false,
  onCloseMobile,
}: MemberListProps) {
  const [expandedMemberId, setExpandedMemberId] = useState<string | null>(null);
  const [savingUserId, setSavingUserId] = useState<string | null>(null);
  const [roleError, setRoleError] = useState<string | null>(null);

  const isOwner = myRole === 'Owner';

  const onlineMembers = members.filter((m) => m.status !== 'offline');
  const offlineMembers = members.filter((m) => m.status === 'offline');

  const sortByRole = (list: UserProfile[]) =>
    [...list].sort((a, b) => getRolePriority(a.role) - getRolePriority(b.role));

  const sortedOnline = sortByRole(onlineMembers);
  const sortedOffline = sortByRole(offlineMembers);

  const handleAssignRole = async (userId: string, nextRole: ServerRole) => {
    if (!onChangeMemberRole) return;
    setSavingUserId(userId);
    setRoleError(null);
    try {
      await onChangeMemberRole(userId, nextRole);
    } catch (err) {
      setRoleError(err instanceof Error ? err.message : 'Unable to update role.');
    } finally {
      setSavingUserId(null);
    }
  };

  const renderMemberRow = (member: UserProfile, offline = false) => {
    const memberRole = member.role ?? 'Member';
    const canAssignRole =
      isOwner &&
      Boolean(onChangeMemberRole) &&
      member.id !== currentUserId &&
      memberRole !== 'Owner';
    const isExpanded = canAssignRole && expandedMemberId === member.id;
    const isSaving = savingUserId === member.id;

    return (
      <div
        key={member.id}
        className={cn(
          'rounded-xl transition',
          isExpanded ? 'border border-[#9D4EDD]/45 bg-[#1E1B2E]/90' : ''
        )}
      >
        <button
          type="button"
          onClick={() => {
            if (canAssignRole) {
              setRoleError(null);
              setExpandedMemberId((prev) => (prev === member.id ? null : member.id));
              return;
            }
            if (onViewProfile) {
              onViewProfile(member);
            } else {
              onStartDm?.(member.id);
            }
          }}
          className={cn(
            'flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left transition hover:bg-[#1a1628]',
            offline && !isExpanded && 'opacity-70 hover:opacity-100'
          )}
        >
          <UserAvatar user={member} size="sm" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={cn(
                  'truncate text-xs font-semibold',
                  getRoleUsernameClass(memberRole)
                )}
              >
                {member.displayName}
              </span>
              <RoleBadge role={memberRole} />
              {!offline && <GameStatusBadge user={member} compact />}
            </div>
          </div>
          {canAssignRole && (
            <ChevronDown
              className={cn(
                'h-3.5 w-3.5 shrink-0 text-zinc-400 transition-transform',
                isExpanded && 'rotate-180 text-[#c77dff]'
              )}
            />
          )}
        </button>

        {isExpanded && (
          <div className="space-y-2 border-t border-violet-500/20 px-2.5 py-2.5">
            <div>
              <label className="mb-1 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                <Shield className="h-3 w-3 text-[#9D4EDD]" />
                Assign Role
                {isSaving && <Loader2 className="ml-auto h-3 w-3 animate-spin text-[#c77dff]" />}
              </label>
              <select
                disabled={isSaving}
                value={memberRole}
                onChange={(e) => void handleAssignRole(member.id, e.target.value as ServerRole)}
                className="w-full rounded-lg border border-[#9D4EDD]/40 bg-[#121218] px-2.5 py-1.5 text-xs font-medium text-zinc-100 focus:border-[#9D4EDD] focus:outline-none disabled:opacity-60"
              >
                {memberRole === 'Admin' && <option value="Admin">Admin</option>}
                {ASSIGNABLE_SERVER_ROLES.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5">
              {onStartDm && (
                <button
                  type="button"
                  onClick={() => onStartDm(member.id)}
                  className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-violet-500/25 bg-[#121218] px-2 py-1 text-[11px] font-semibold text-zinc-200 transition hover:border-[#9D4EDD] hover:text-white"
                >
                  <MessageSquare className="h-3 w-3 text-[#c77dff]" />
                  Message
                </button>
              )}
              {onViewProfile && (
                <button
                  type="button"
                  onClick={() => onViewProfile(member)}
                  className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-violet-500/25 bg-[#121218] px-2 py-1 text-[11px] font-semibold text-zinc-200 transition hover:border-[#9D4EDD] hover:text-white"
                >
                  <UserIcon className="h-3 w-3 text-[#c77dff]" />
                  Profile
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <aside
      className={
        mobileDrawer
          ? 'flex h-full w-64 max-w-[85vw] shrink-0 flex-col border-l border-violet-500/15 bg-[#12101a]'
          : 'hidden h-full w-60 shrink-0 flex-col border-l border-violet-500/15 bg-[#12101a] lg:flex'
      }
    >
      <div className="flex h-14 items-center justify-between border-b border-violet-500/15 px-4">
        <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
          Members — {members.length} • {SERVER_BOTS.length} Bots
        </span>
        {mobileDrawer && onCloseMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-violet-500/15 hover:text-white"
            aria-label="Close members list"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto px-2.5 py-3">
        {roleError && (
          <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-2.5 py-2 text-[11px] text-rose-200">
            {roleError}
          </div>
        )}

        {/* Built-in Server Bots */}
        <div>
          <p className="mb-2 flex items-center gap-1.5 px-2 text-[11px] font-semibold uppercase tracking-wider text-[#c77dff]">
            <Bot className="h-3 w-3 text-[#9D4EDD]" />
            BOTS — {SERVER_BOTS.length}
          </p>
          <div className="space-y-1">
            {SERVER_BOTS.map((bot) => {
              const botProfile = botToUserProfile(bot);
              return (
                <button
                  key={bot.id}
                  type="button"
                  onClick={() => onViewProfile?.(botProfile)}
                  className="flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left transition hover:bg-[#1E1B2E]"
                >
                  <UserAvatar user={botProfile} size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate text-xs font-semibold text-white">
                        {bot.displayName}
                      </span>
                      <span className="inline-flex shrink-0 items-center rounded border border-[#9D4EDD]/70 bg-[#9D4EDD]/25 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-[#e0aaff] shadow-[0_0_10px_rgba(157,78,221,0.45)]">
                        BOT
                      </span>
                    </div>
                    <p className="truncate text-[10px] text-zinc-400">{bot.specialty}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <p className="mb-2 px-2 text-[11px] font-semibold uppercase tracking-wider text-violet-300/75">
            Online — {sortedOnline.length}
          </p>
          <div className="space-y-1">
            {sortedOnline.map((member) => renderMemberRow(member, false))}
          </div>
        </div>

        {sortedOffline.length > 0 && (
          <div>
            <p className="mb-2 px-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              Offline — {sortedOffline.length}
            </p>
            <div className="space-y-1">
              {sortedOffline.map((member) => renderMemberRow(member, true))}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
