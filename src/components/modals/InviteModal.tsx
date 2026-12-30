import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  Camera,
  Check,
  Compass,
  Copy,
  Loader2,
  LogOut,
  RefreshCw,
  Shield,
  Trash2,
  UserMinus,
  X,
} from 'lucide-react';
import { DISCOVER_CATEGORIES } from '../../services/communityService';
import type { Server, ServerRole, UserProfile } from '../../types';
import { ASSIGNABLE_SERVER_ROLES, getRoleUsernameClass, RoleBadge } from '../common/RoleBadge';
import { UserAvatar } from '../common/UserAvatar';

interface InviteModalProps {
  open: boolean;
  server: Server;
  members: UserProfile[];
  currentUserId: string;
  myRole: ServerRole;
  onClose: () => void;
  onChangeMemberRole: (userId: string, role: ServerRole) => Promise<void> | void;
  onKickMember: (userId: string) => Promise<void> | void;
  onRegenerateInvite: () => Promise<void> | void;
  onUploadServerIcon: (file: File) => Promise<string> | string;
  onRemoveServerIcon: () => Promise<void> | void;
  onUpdateServerDiscover?: (isPublic: boolean, discoverCategory: string) => Promise<void> | void;
  onLeaveServer: () => Promise<void> | void;
  onDeleteServer: () => Promise<void> | void;
}

export function InviteModal({
  open,
  server,
  members,
  currentUserId,
  myRole,
  onClose,
  onChangeMemberRole,
  onKickMember,
  onRegenerateInvite,
  onUploadServerIcon,
  onRemoveServerIcon,
  onUpdateServerDiscover,
  onLeaveServer,
  onDeleteServer,
}: InviteModalProps) {
  const [copied, setCopied] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [iconPreview, setIconPreview] = useState<string | undefined>(server.iconUrl);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const iconInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setIconPreview(server.iconUrl);
      setNotice(null);
      setError(null);
    }
  }, [open, server.iconUrl]);

  if (!open) return null;

  const isOwner = myRole === 'Owner';
  const canManageRoles = isOwner;

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(server.inviteCode);
    } catch {
      // Clipboard fallback ignored
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const runAction = async (key: string, fn: () => Promise<void> | void) => {
    setError(null);
    setNotice(null);
    setBusyId(key);
    try {
      await fn();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleIconFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setError(null);
    setNotice(null);
    const localUrl = URL.createObjectURL(file);
    setIconPreview(localUrl);
    setBusyId('server-icon');

    try {
      const publicUrl = await onUploadServerIcon(file);
      setIconPreview(publicUrl);
      setNotice('Server icon updated!');
    } catch (err) {
      setIconPreview(server.iconUrl);
      setError(err instanceof Error ? err.message : 'Unable to upload server icon.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-violet-500/25 bg-[#151221] p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-lg font-bold text-white">
              {isOwner ? 'Server Settings & Members' : 'Invite & Server Members'}
            </h3>
            <p className="text-xs text-zinc-400">
              {server.name} • Your role: <span className="text-violet-300">{myRole}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-violet-500/15 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <p className="mb-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
            {error}
          </p>
        )}
        {notice && (
          <p className="mb-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
            {notice}
          </p>
        )}

        {/* Server Icon (Owner) */}
        {isOwner && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-violet-500/20 bg-[#0d0b14] p-3.5">
            <div className="flex items-center gap-3">
              <div
                className={`flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br ${server.iconColor} text-sm font-bold text-white`}
              >
                {iconPreview ? (
                  <img
                    src={iconPreview}
                    alt={server.name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  server.shortName
                )}
              </div>
              <div>
                <p className="text-xs font-semibold text-white">Custom Server Icon</p>
                <p className="text-[11px] text-zinc-400">JPG, PNG, or WebP up to 5 MB</p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <input
                ref={iconInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => void handleIconFileChange(e)}
                className="hidden"
              />
              <button
                type="button"
                disabled={busyId === 'server-icon'}
                onClick={() => iconInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-60"
              >
                {busyId === 'server-icon' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Camera className="h-3.5 w-3.5" />
                )}
                Upload Icon
              </button>
              {iconPreview && (
                <button
                  type="button"
                  disabled={busyId === 'remove-icon'}
                  onClick={() =>
                    void runAction('remove-icon', async () => {
                      await onRemoveServerIcon();
                      setIconPreview(undefined);
                      setNotice('Server icon removed.');
                    })
                  }
                  className="rounded-lg border border-zinc-700 px-2.5 py-1.5 text-xs text-zinc-300 hover:border-rose-500/40 hover:text-rose-300"
                >
                  Remove
                </button>
              )}
            </div>
          </div>
        )}

        {/* Invite Code */}
        <div className="mb-5 rounded-xl border border-violet-500/20 bg-[#0d0b14] p-3.5">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-xs font-semibold text-zinc-300">Server Invite Code</p>
            {canManageRoles && (
              <button
                type="button"
                disabled={busyId === 'regen'}
                onClick={() => void runAction('regen', onRegenerateInvite)}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-violet-300 hover:text-white"
              >
                <RefreshCw className={`h-3 w-3 ${busyId === 'regen' ? 'animate-spin' : ''}`} />
                New Code
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              readOnly
              value={server.inviteCode}
              className="flex-1 rounded-lg bg-[#161224] px-3 py-2 font-mono text-xs font-semibold tracking-wider text-violet-200 focus:outline-none"
            />
            <button
              type="button"
              onClick={copyCode}
              className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-violet-500"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied' : 'Copy Code'}
            </button>
          </div>
          <p className="mt-2 text-[11px] text-zinc-500">
            Friends can join this server from the <strong>+</strong> button using this invite code.
          </p>
        </div>

        {/* Discover Directory Visibility */}
        {canManageRoles && onUpdateServerDiscover && (
          <div className="mb-5 rounded-xl border border-[#9D4EDD]/30 bg-[#0d0b14] p-3.5">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 text-xs font-bold text-white">
                  <Compass className="h-3.5 w-3.5 text-emerald-400" />
                  Make Server Public in Discover
                </p>
                <p className="mt-0.5 text-[11px] text-zinc-400">
                  List this server in the public Discover directory so players can join in 1 tap.
                </p>
              </div>
              <button
                type="button"
                disabled={busyId === 'discover-toggle'}
                onClick={() =>
                  void runAction('discover-toggle', async () => {
                    const nextPublic = !server.isPublic;
                    await onUpdateServerDiscover(
                      nextPublic,
                      server.discoverCategory || 'Free Fire'
                    );
                    setNotice(
                      nextPublic
                        ? 'Server is now listed in Discover!'
                        : 'Server removed from public Discover.'
                    );
                  })
                }
                className={
                  server.isPublic
                    ? 'shrink-0 rounded-full bg-emerald-500 px-3 py-1 text-[11px] font-bold text-black transition hover:brightness-110 disabled:opacity-60'
                    : 'shrink-0 rounded-full border border-violet-500/35 bg-[#161224] px-3 py-1 text-[11px] font-semibold text-zinc-300 transition hover:border-[#9D4EDD] hover:text-white disabled:opacity-60'
                }
              >
                {busyId === 'discover-toggle'
                  ? 'Saving...'
                  : server.isPublic
                    ? 'Public ON'
                    : 'Private'}
              </button>
            </div>

            {server.isPublic && (
              <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-violet-500/15 pt-2.5">
                <span className="mr-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                  Category:
                </span>
                {DISCOVER_CATEGORIES.filter((c) => c !== 'All').map((cat) => {
                  const active = (server.discoverCategory || 'Free Fire') === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      disabled={busyId === 'discover-cat'}
                      onClick={() =>
                        void runAction('discover-cat', async () => {
                          await onUpdateServerDiscover(true, cat);
                          setNotice(`Discover category set to ${cat}.`);
                        })
                      }
                      className={
                        active
                          ? 'rounded-lg bg-[#9D4EDD] px-2.5 py-1 text-[10px] font-bold text-white'
                          : 'rounded-lg border border-violet-500/20 bg-[#161224] px-2.5 py-1 text-[10px] font-medium text-zinc-300 hover:border-[#9D4EDD]'
                      }
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Role & Member Management */}
        <div>
          <div className="mb-2.5 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
            <Shield className="h-3.5 w-3.5 text-violet-400" />
            Members & Roles ({members.length})
          </div>
          <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
            {members.map((member) => {
              const memberRole = member.role ?? 'Member';
              const canEditThisMember =
                isOwner && member.id !== currentUserId && memberRole !== 'Owner';

              return (
                <div
                  key={member.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-violet-500/10 bg-[#110e1b] px-3 py-2"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    <UserAvatar user={member} size="sm" />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className={`truncate text-xs font-semibold ${getRoleUsernameClass(memberRole)}`}>
                          {member.displayName}
                        </p>
                        <RoleBadge role={memberRole} />
                        {member.id === currentUserId && (
                          <span className="text-[10px] text-violet-300">(You)</span>
                        )}
                      </div>
                      <p className="truncate text-[11px] text-zinc-500">@{member.username}</p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {canEditThisMember ? (
                      <>
                        <select
                          disabled={busyId === member.id}
                          value={memberRole}
                          onChange={(e) =>
                            void runAction(member.id, () =>
                              onChangeMemberRole(member.id, e.target.value as ServerRole)
                            )
                          }
                          className="rounded-lg border border-violet-500/20 bg-[#181426] px-2.5 py-1 text-xs text-zinc-200 focus:border-violet-400 focus:outline-none"
                        >
                          {memberRole === 'Admin' && <option value="Admin">Admin</option>}
                          {ASSIGNABLE_SERVER_ROLES.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={busyId === `kick-${member.id}`}
                          onClick={() =>
                            void runAction(`kick-${member.id}`, () => onKickMember(member.id))
                          }
                          title="Remove from server"
                          className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-rose-500/20 hover:text-rose-300"
                        >
                          {busyId === `kick-${member.id}` ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <UserMinus className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </>
                    ) : (
                      <span className="rounded-lg bg-violet-500/15 px-2.5 py-1 text-[11px] font-semibold text-violet-200">
                        {memberRole}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer Server Actions */}
        <div className="mt-5 flex items-center justify-between border-t border-violet-500/15 pt-4">
          {isOwner ? (
            <button
              type="button"
              disabled={busyId === 'delete-srv'}
              onClick={() => void runAction('delete-srv', onDeleteServer)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-300 transition hover:bg-rose-500 hover:text-white"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete Server
            </button>
          ) : (
            <button
              type="button"
              disabled={busyId === 'leave-srv'}
              onClick={() => void runAction('leave-srv', onLeaveServer)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-300 transition hover:bg-rose-500 hover:text-white"
            >
              <LogOut className="h-3.5 w-3.5" />
              Leave Server
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-[#201b33] px-4 py-2 text-xs font-semibold text-zinc-200 hover:bg-violet-600/30"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
