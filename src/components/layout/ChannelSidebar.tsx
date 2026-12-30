import { useEffect, useState } from 'react';
import { getBannerPresentation } from '../../lib/banner';
import {
  BACK_DISMISS_OVERLAY_EVENT,
  pushBackHistoryGuard,
} from '../../hooks/useAndroidBackButton';
import {
  Bell,
  BellOff,
  Bot,
  ChevronDown,
  Hash,
  Headphones,
  HelpCircle,
  Lock,
  Mic,
  MicOff,
  PhoneOff,
  Plus,
  Settings,
  Shield,
  Signal,
  Trash2,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  DirectMessageThread,
  GameStatusState,
  Server,
  ServerChannel,
  ServerRole,
  UserProfile,
  UserStatus,
} from '../../types';
import type { NotificationPermissionState } from '../../utils/notificationManager';
import { GameStatusBadge, getEffectiveStatusDotClass } from '../common/GameStatusBadge';
import { QuickStatusPicker } from '../common/QuickStatusPicker';
import { getRoleUsernameClass, RoleBadge } from '../common/RoleBadge';
import { UserAvatar } from '../common/UserAvatar';
import { cn } from '../../lib/cn';

interface ChannelSidebarProps {
  mode: 'home' | 'server';
  server?: Server;
  myRole?: ServerRole;
  activeChannelId: string;
  activeHomeTab: 'friends' | 'dm' | 'ai';
  activeDmId: string;
  dmThreads: DirectMessageThread[];
  usersById: Record<string, UserProfile>;
  currentUser: UserProfile;
  connectedVoiceChannel: ServerChannel | null;
  isMuted: boolean;
  isDeafened: boolean;
  onSelectChannel: (channelId: string) => void;
  onSelectFriends: () => void;
  onSelectAi: () => void;
  onSelectDm: (dmId: string) => void;
  onOpenCreateChannel: () => void;
  onDeleteChannel?: (channelId: string) => void;
  onOpenInvite: () => void;
  onOpenSettings: () => void;
  onOpenSupport: () => void;
  onToggleMute: () => void;
  onToggleDeafen: () => void;
  onDisconnectVoice: () => void;
  onChangeStatus: (status: UserStatus) => void;
  onUpdateGameStatus?: (patch: {
    status: UserStatus;
    statusState: GameStatusState;
    customStatus: string;
  }) => Promise<void> | void;
  notificationPermission?: NotificationPermissionState;
  onEnableNotifications?: () => Promise<NotificationPermissionState>;
  onSendTestNotification?: () => Promise<void>;
}

export function ChannelSidebar({
  mode,
  server,
  myRole = 'Member',
  activeChannelId,
  activeHomeTab,
  activeDmId,
  dmThreads,
  usersById,
  currentUser,
  connectedVoiceChannel,
  isMuted,
  isDeafened,
  onSelectChannel,
  onSelectFriends,
  onSelectAi,
  onSelectDm,
  onOpenCreateChannel,
  onDeleteChannel,
  onOpenInvite,
  onOpenSettings,
  onOpenSupport,
  onToggleMute,
  onToggleDeafen,
  onDisconnectVoice,
  onChangeStatus,
  onUpdateGameStatus,
  notificationPermission = 'default',
  onEnableNotifications,
  onSendTestNotification,
}: ChannelSidebarProps) {
  const [collapsedCategories, setCollapsedCategories] = useState<Record<string, boolean>>({});
  const [statusMenuOpen, setStatusMenuOpen] = useState(false);

  useEffect(() => {
    const onBackDismiss = (e: Event) => {
      if (statusMenuOpen) {
        e.preventDefault();
        setStatusMenuOpen(false);
      }
    };
    window.addEventListener(BACK_DISMISS_OVERLAY_EVENT, onBackDismiss);
    return () => window.removeEventListener(BACK_DISMISS_OVERLAY_EVENT, onBackDismiss);
  }, [statusMenuOpen]);
  const [notifBusy, setNotifBusy] = useState(false);
  const [notifToast, setNotifToast] = useState<string | null>(null);

  const triggerEnableNotifs = async () => {
    if (notifBusy) return;
    setNotifBusy(true);
    try {
      const next = await onEnableNotifications?.();
      setNotifToast(
        next === 'granted'
          ? 'Alerts Enabled!'
          : next === 'denied'
            ? 'Blocked in browser settings'
            : 'In-App Alerts Enabled!'
      );
      window.setTimeout(() => setNotifToast(null), 2600);
    } finally {
      setNotifBusy(false);
    }
  };

  const canCreateChannel = myRole === 'Owner' || myRole === 'Admin';
  const canDeleteChannel = myRole === 'Owner';

  const toggleCategory = (category: string) => {
    setCollapsedCategories((prev) => ({ ...prev, [category]: !prev[category] }));
  };

  const groupedChannels = (server?.channels ?? []).reduce<Record<string, ServerChannel[]>>(
    (acc, ch) => {
      if (!acc[ch.category]) acc[ch.category] = [];
      acc[ch.category].push(ch);
      return acc;
    },
    {}
  );

  return (
    <aside className="flex h-full w-60 shrink-0 flex-col border-r border-violet-500/15 bg-[#12101a] sm:w-64">
      {/* Header */}
      {mode === 'server' && server ? (
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-violet-500/15 px-4">
          <div className="min-w-0">
            <h2 className="truncate text-sm font-bold text-white">{server.name}</h2>
            <p className="truncate text-[11px] text-violet-300/70">
              {server.memberCount} {server.memberCount === 1 ? 'member' : 'members'} •{' '}
              {server.inviteCode}
            </p>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onOpenInvite}
              title={myRole === 'Owner' ? 'Server Settings & Members' : 'Invite & Server Members'}
              className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-violet-500/15 hover:text-violet-200"
            >
              <UserPlus className="h-4 w-4" />
            </button>
            {canCreateChannel && (
              <button
                type="button"
                onClick={onOpenCreateChannel}
                title="Create Channel"
                className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-violet-500/15 hover:text-violet-200"
              >
                <Plus className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      ) : mode === 'server' ? (
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-violet-500/15 px-4">
          <h2 className="text-sm font-bold text-white">No Server Selected</h2>
        </div>
      ) : (
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-violet-500/15 px-4">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-violet-400 shadow-[0_0_8px_#a78bfa]" />
            <h2 className="text-sm font-bold text-white">Direct Messages</h2>
          </div>
          <button
            type="button"
            onClick={() =>
              setStatusMenuOpen((v) => {
                const next = !v;
                if (next) pushBackHistoryGuard('statusPicker');
                return next;
              })
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#9D4EDD]/35 bg-[#1E1B2E] px-2 py-1 text-[10px] font-semibold text-violet-200 transition hover:border-[#9D4EDD] hover:text-white"
            title="Set quick game status"
          >
            <span
              className={cn(
                'h-2 w-2 rounded-full',
                getEffectiveStatusDotClass(currentUser)
              )}
            />
            Set Status
          </button>
        </div>
      )}

      {/* Compact Quick Status bar below server header for fast 1-tap access */}
      {mode === 'server' && (
        <div className="flex items-center justify-between gap-2 border-b border-violet-500/10 bg-[#121218]/80 px-3 py-1.5">
          <GameStatusBadge user={currentUser} compact />
          <button
            type="button"
            onClick={() =>
              setStatusMenuOpen((v) => {
                const next = !v;
                if (next) pushBackHistoryGuard('statusPicker');
                return next;
              })
            }
            className="ml-auto inline-flex shrink-0 items-center gap-1 rounded-md border border-[#9D4EDD]/35 bg-[#1E1B2E] px-2 py-0.5 text-[10px] font-semibold text-purple-200 transition hover:border-[#9D4EDD] hover:bg-[#9D4EDD]/20 hover:text-white"
          >
            <span
              className={cn(
                'h-1.5 w-1.5 rounded-full',
                getEffectiveStatusDotClass(currentUser)
              )}
            />
            Set Status
          </button>
        </div>
      )}

      {/* Navigation Body */}
      <div className="flex-1 space-y-4 overflow-y-auto px-2.5 py-3">
        {mode === 'home' ? (
          <>
            <div className="space-y-1.5">
              <button
                type="button"
                onClick={onSelectAi}
                className={cn(
                  'flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition',
                  activeHomeTab === 'ai'
                    ? 'border border-fuchsia-500/40 bg-gradient-to-r from-violet-600/35 to-fuchsia-600/25 text-white shadow-sm'
                    : 'border border-violet-500/15 bg-[#181426] text-zinc-200 hover:border-violet-400/35 hover:text-white'
                )}
              >
                <span className="flex items-center gap-2.5">
                  <Bot className="h-4 w-4 text-fuchsia-400" />
                  <span>MyChat AI</span>
                </span>
                <span className="rounded-md bg-fuchsia-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-fuchsia-300">
                  AI
                </span>
              </button>

              <button
                type="button"
                onClick={onSelectFriends}
                className={cn(
                  'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition',
                  activeHomeTab === 'friends'
                    ? 'border border-violet-500/30 bg-gradient-to-r from-violet-600/30 to-purple-600/20 text-white'
                    : 'text-zinc-400 hover:bg-[#1b1728] hover:text-zinc-100'
                )}
              >
                <Users className="h-4 w-4 text-violet-400" />
                <span>Friends</span>
              </button>
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between px-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  Direct Messages
                </span>
              </div>
              <div className="space-y-1">
                {dmThreads.map((thread) => {
                  const user = usersById[thread.participantId];
                  if (!user) return null;
                  const isActive = activeHomeTab === 'dm' && activeDmId === thread.id;
                  return (
                    <button
                      key={thread.id}
                      type="button"
                      onClick={() => onSelectDm(thread.id)}
                      className={cn(
                        'flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition',
                        isActive
                          ? 'border border-violet-500/30 bg-violet-600/25 text-white'
                          : 'text-zinc-300 hover:bg-[#1b1728]'
                      )}
                    >
                      <UserAvatar user={user} size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <div className="flex min-w-0 flex-wrap items-center gap-1">
                            <span className={cn('truncate text-xs font-semibold', getRoleUsernameClass(user.role))}>
                              {user.displayName}
                            </span>
                            <RoleBadge role={user.role} />
                          </div>
                          <span className="shrink-0 text-[10px] text-zinc-500">{thread.lastMessageTime}</span>
                        </div>
                        <p className="truncate text-[11px] text-zinc-400">
                          {thread.lastMessagePreview}
                        </p>
                      </div>
                      {thread.unreadCount > 0 && (
                        <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-fuchsia-500 px-1 text-[10px] font-bold text-white">
                          {thread.unreadCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        ) : !server ? (
          <div className="rounded-xl border border-dashed border-violet-500/20 p-4 text-center text-xs text-zinc-400">
            Create or join a community server from the left sidebar to see channels.
          </div>
        ) : (
          Object.entries(groupedChannels).map(([category, channels]) => {
            const isCollapsed = collapsedCategories[category];
            return (
              <div key={category}>
                <button
                  type="button"
                  onClick={() => toggleCategory(category)}
                  className="mb-1 flex w-full items-center justify-between px-1.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-400 hover:text-zinc-200"
                >
                  <span className="flex items-center gap-1">
                    <ChevronDown
                      className={cn('h-3 w-3 transition-transform', isCollapsed && '-rotate-90')}
                    />
                    {category}
                  </span>
                  {canCreateChannel && (
                    <Plus
                      className="h-3.5 w-3.5 opacity-60 hover:opacity-100"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenCreateChannel();
                      }}
                    />
                  )}
                </button>

                {!isCollapsed && (
                  <div className="space-y-0.5">
                    {channels.map((channel) => {
                      const isActive = activeChannelId === channel.id;
                      const unread = !isActive ? (channel.unreadCount ?? 0) : 0;
                      const hasUnread = unread > 0;
                      const voiceUsers = (channel.activeVoiceUserIds ?? [])
                        .map((id) => usersById[id])
                        .filter(Boolean);

                      return (
                        <div key={channel.id} className="relative">
                          {hasUnread && (
                            <span
                              className={cn(
                                'pointer-events-none absolute -left-2.5 top-1/2 h-4 w-1 -translate-y-1/2 rounded-r-full bg-[#9D4EDD]',
                                channel.hasMention
                                  ? 'shadow-[0_0_12px_#9D4EDD]'
                                  : 'shadow-[0_0_8px_rgba(157,78,221,0.8)]'
                              )}
                            />
                          )}
                          <div
                            className={cn(
                              'group flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-sm transition',
                              isActive
                                ? 'border border-violet-500/25 bg-gradient-to-r from-violet-600/30 to-purple-600/15 font-medium text-white'
                                : hasUnread
                                  ? 'bg-[#1E1B2E]/60 font-bold text-white hover:bg-[#1E1B2E]'
                                  : 'text-zinc-400 hover:bg-[#1a1628] hover:text-zinc-100'
                            )}
                          >
                            <button
                              type="button"
                              onClick={() => onSelectChannel(channel.id)}
                              className="flex min-w-0 flex-1 items-center gap-2 text-left"
                            >
                              {channel.type === 'voice' ? (
                                <Volume2
                                  className={cn(
                                    'h-4 w-4 shrink-0',
                                    isActive ? 'text-violet-300' : 'text-zinc-500'
                                  )}
                                />
                              ) : channel.isPrivate ? (
                                <Lock
                                  className={cn(
                                    'h-3.5 w-3.5 shrink-0',
                                    isActive ? 'text-fuchsia-300' : 'text-amber-400/80'
                                  )}
                                />
                              ) : (
                                <Hash
                                  className={cn(
                                    'h-4 w-4 shrink-0',
                                    isActive || hasUnread ? 'text-[#c77dff]' : 'text-zinc-500'
                                  )}
                                />
                              )}
                              <span
                                className={cn(
                                  'truncate',
                                  hasUnread && !isActive && 'font-bold text-white'
                                )}
                              >
                                {channel.name}
                              </span>
                            </button>

                            <span className="flex items-center gap-1">
                              {channel.isPrivate && (
                                <Shield className="h-3 w-3 text-violet-400/70" />
                              )}
                              {canDeleteChannel &&
                                (server.channels.length ?? 0) > 1 &&
                                onDeleteChannel && (
                                  <button
                                    type="button"
                                    onClick={() => onDeleteChannel(channel.id)}
                                    title="Delete Channel"
                                    className="hidden rounded p-0.5 text-zinc-500 hover:text-rose-400 group-hover:inline-flex"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </button>
                                )}
                              {hasUnread ? (
                                <span
                                  className={cn(
                                    'flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full bg-[#9D4EDD] px-1.5 text-[10px] font-bold text-white',
                                    channel.hasMention
                                      ? 'ring-1 ring-[#e0aaff]/70 shadow-[0_0_12px_rgba(157,78,221,0.9)]'
                                      : 'shadow-[0_0_8px_rgba(157,78,221,0.55)]'
                                  )}
                                  title={
                                    channel.hasMention
                                      ? 'Unread mention'
                                      : `${unread} unread message${unread === 1 ? '' : 's'}`
                                  }
                                >
                                  {channel.hasMention ? `@${unread > 99 ? '99+' : unread}` : unread > 99 ? '99+' : unread}
                                </span>
                              ) : null}
                            </span>
                          </div>

                          {channel.type === 'voice' && voiceUsers.length > 0 && (
                            <div className="mb-1.5 ml-6 mt-1 space-y-1 border-l border-violet-500/20 pl-2.5">
                              {voiceUsers.map((vu) => (
                                <div
                                  key={vu.id}
                                  className="flex items-center gap-2 rounded-lg py-0.5 text-xs text-zinc-300"
                                >
                                  <UserAvatar user={vu} size="xs" showStatus={false} />
                                  <span className="truncate">{vu.displayName}</span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Active Voice Connection Mini-Bar */}
      {connectedVoiceChannel && (
        <div className="border-t border-emerald-500/20 bg-emerald-950/25 px-3 py-2">
          <div className="flex items-center justify-between">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
                <Signal className="h-3.5 w-3.5" />
                <span>Voice Connected</span>
              </div>
              <p className="truncate text-[11px] text-zinc-400">{connectedVoiceChannel.name}</p>
            </div>
            <button
              type="button"
              onClick={onDisconnectVoice}
              title="Disconnect Voice"
              className="rounded-lg bg-rose-500/15 p-1.5 text-rose-400 transition hover:bg-rose-500 hover:text-white"
            >
              <PhoneOff className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Quick Enable Notifications Banner */}
      {notificationPermission !== 'unsupported' && (
        <div className="pointer-events-auto relative z-20 border-t border-violet-500/15 bg-[#121218] px-2.5 py-2">
          <div className="flex items-center justify-between gap-2 rounded-xl border border-[#9D4EDD]/40 bg-[#1E1B2E] px-2.5 py-1.5 shadow-sm">
            <button
              type="button"
              disabled={notifBusy}
              onClick={() => {
                if (notificationPermission !== 'granted') {
                  void triggerEnableNotifs();
                } else {
                  onOpenSettings();
                }
              }}
              className="pointer-events-auto flex min-w-0 flex-1 items-center gap-2 text-left"
              title="Manage notification permission"
            >
              {notificationPermission === 'denied' ? (
                <BellOff className="h-3.5 w-3.5 shrink-0 text-rose-400" />
              ) : (
                <Bell
                  className={cn(
                    'h-3.5 w-3.5 shrink-0',
                    notificationPermission === 'granted'
                      ? 'text-emerald-400'
                      : 'text-[#c77dff]'
                  )}
                />
              )}
              <span className="truncate text-[11px] font-semibold text-zinc-100">
                {notifToast
                  ? notifToast
                  : notificationPermission === 'granted'
                    ? 'Alerts: Enabled'
                    : notificationPermission === 'denied'
                      ? 'Alerts: Blocked'
                      : 'Enable Notifications'}
              </span>
            </button>

            {notificationPermission === 'granted' && onSendTestNotification ? (
              <button
                type="button"
                onClick={() => void onSendTestNotification()}
                className="pointer-events-auto shrink-0 rounded-md border border-[#9D4EDD]/50 bg-[#121218] px-2 py-0.5 text-[10px] font-bold text-[#e0aaff] transition hover:border-[#9D4EDD] hover:text-white active:scale-95"
              >
                Test
              </button>
            ) : (
              <button
                type="button"
                disabled={notifBusy}
                onClick={() => void triggerEnableNotifs()}
                className="pointer-events-auto shrink-0 rounded-md bg-[#9D4EDD] px-2 py-0.5 text-[10px] font-bold text-white shadow-[0_0_10px_rgba(157,78,221,0.5)] transition hover:brightness-110 active:scale-95 disabled:opacity-60"
              >
                {notifBusy
                  ? '...'
                  : notificationPermission === 'denied'
                    ? 'Enable'
                    : 'Tap to Enable'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* User Profile Panel */}
      <div className="group/profile relative border-t border-violet-500/15 bg-[#0e0c15] p-2.5">
        {(() => {
          const userBanner = getBannerPresentation(
            currentUser.bannerColor,
            currentUser.bannerUrl
          );
          return (
            <>
              <div
                className={cn(
                  'pointer-events-none absolute inset-x-0 top-0 h-0.5 opacity-80',
                  userBanner.className
                )}
                style={userBanner.style}
              />

              {/* Hover / Click Profile Banner Popout */}
              <div
                className={cn(
                  'absolute bottom-16 left-2.5 right-2.5 z-30 overflow-hidden rounded-2xl border border-violet-500/30 bg-[#171324] shadow-2xl transition',
                  statusMenuOpen
                    ? 'pointer-events-auto opacity-100'
                    : 'pointer-events-none opacity-0 group-hover/profile:opacity-100'
                )}
              >
                <div
                  className={cn(
                    'relative z-0 aspect-[5/2] w-full overflow-hidden',
                    userBanner.className
                  )}
                  style={userBanner.style}
                />
                <div className="px-4 pb-3">
                  <div className="mb-2 flex items-start justify-between gap-2 pt-2">
                    <div className="relative z-20 -mt-8 shrink-0">
                      <UserAvatar
                        user={currentUser}
                        size="md"
                        className="rounded-full ring-4 ring-[#171324]"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setStatusMenuOpen(false);
                        onOpenSettings();
                      }}
                      className="relative z-20 shrink-0 whitespace-nowrap rounded-lg bg-violet-600/25 px-2.5 py-1 text-[10px] font-semibold text-violet-200 transition hover:bg-violet-600 hover:text-white"
                    >
                      Edit Profile
                    </button>
                  </div>
                  <p className="truncate text-xs font-bold text-white">
                    {currentUser.displayName}
                  </p>
                  <p className="truncate text-[10px] text-zinc-400">
                    @{currentUser.username} {currentUser.tag}
                  </p>
                  {currentUser.bio && (
                    <p className="mt-1.5 line-clamp-2 text-[11px] text-zinc-300">
                      {currentUser.bio}
                    </p>
                  )}

                  {statusMenuOpen ? (
                    <div className="mt-2.5 border-t border-violet-500/15 pt-2">
                      <QuickStatusPicker
                        currentStatus={currentUser.status}
                        currentStatusState={currentUser.statusState}
                        currentCustomStatus={currentUser.customStatus}
                        onSaveStatus={async (patch) => {
                          if (onUpdateGameStatus) {
                            await onUpdateGameStatus(patch);
                          } else {
                            onChangeStatus(patch.status);
                          }
                        }}
                        onClose={() => setStatusMenuOpen(false)}
                      />
                    </div>
                  ) : null}
                </div>
              </div>
            </>
          );
        })()}

        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() =>
              setStatusMenuOpen((v) => {
                const next = !v;
                if (next) pushBackHistoryGuard('statusPicker');
                return next;
              })
            }
            className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl p-1 text-left transition hover:bg-[#1a1628]"
          >
            <UserAvatar user={currentUser} size="sm" />
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-white">{currentUser.displayName}</p>
              <div className="mt-0.5 flex items-center gap-1">
                {currentUser.customStatus || (currentUser.statusState && currentUser.statusState !== 'online') ? (
                  <GameStatusBadge user={currentUser} compact showDot={false} />
                ) : (
                  <p className="truncate text-[10px] text-zinc-400">{currentUser.tag}</p>
                )}
              </div>
            </div>
          </button>

          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={onToggleMute}
              title={isMuted ? 'Unmute Microphone' : 'Mute Microphone'}
              className={cn(
                'rounded-lg p-1.5 transition',
                isMuted
                  ? 'bg-rose-500/20 text-rose-400 hover:bg-rose-500/30'
                  : 'text-zinc-400 hover:bg-[#1d182b] hover:text-zinc-100'
              )}
            >
              {isMuted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={onToggleDeafen}
              title={isDeafened ? 'Undeafen Audio' : 'Deafen Audio'}
              className={cn(
                'rounded-lg p-1.5 transition',
                isDeafened
                  ? 'bg-rose-500/20 text-rose-400 hover:bg-rose-500/30'
                  : 'text-zinc-400 hover:bg-[#1d182b] hover:text-zinc-100'
              )}
            >
              {isDeafened ? <VolumeX className="h-4 w-4" /> : <Headphones className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={onOpenSupport}
              title="Help & Support"
              className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-[#1d182b] hover:text-violet-300"
            >
              <HelpCircle className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              title="User Settings"
              className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-[#1d182b] hover:text-violet-300"
            >
              <Settings className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
}
