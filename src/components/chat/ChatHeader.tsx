import { useState } from 'react';
import {
  ArrowLeft,
  AtSign,
  Bot,
  Hash,
  Image as ImageIcon,
  Lock,
  Menu,
  Phone,
  Pin,
  Search,
  Shield,
  Users,
  Video,
  Volume2,
  X,
} from 'lucide-react';
import type { ServerChannel, UserProfile } from '../../types';
import { UserAvatar } from '../common/UserAvatar';

interface ChatHeaderProps {
  title: string;
  subtitle?: string;
  kind: 'channel' | 'dm' | 'friends' | 'voice' | 'ai';
  channel?: ServerChannel;
  dmUser?: UserProfile;
  canManageChannelAccess?: boolean;
  onOpenChannelAccess?: () => void;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  showMemberList: boolean;
  onToggleMemberList: () => void;
  onToggleMobileMembers?: () => void;
  onStartVoiceCall?: () => void;
  onStartVideoCall?: () => void;
  onOpenMobileMenu: () => void;
  onBack?: () => void;
  showBackButton?: boolean;
  hasUnreadIndicator?: boolean;
  onOpenMediaGallery?: () => void;
  mediaCount?: number;
  pinnedCount?: number;
  onTogglePinned?: () => void;
  onOpenSearchDrawer?: () => void;
  searchDrawerOpen?: boolean;
}

export function ChatHeader({
  title,
  subtitle,
  kind,
  channel,
  dmUser,
  canManageChannelAccess,
  onOpenChannelAccess,
  searchQuery,
  onSearchChange,
  showMemberList,
  onToggleMemberList,
  onToggleMobileMembers,
  onStartVoiceCall,
  onStartVideoCall,
  onOpenMobileMenu,
  onBack,
  showBackButton = false,
  hasUnreadIndicator = false,
  onOpenMediaGallery,
  mediaCount = 0,
  pinnedCount = 0,
  onTogglePinned,
  onOpenSearchDrawer,
  searchDrawerOpen = false,
}: ChatHeaderProps) {
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);

  return (
    <div
      className="safe-area-top w-full max-w-full min-w-0 shrink-0 overflow-hidden border-b border-violet-500/15 bg-[#151221]/90 backdrop-blur-md"
      style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
    >
      <header className="flex min-h-[60px] w-full max-w-full min-w-0 items-center justify-between gap-1.5 overflow-hidden px-3 py-2.5 md:min-h-[52px] md:gap-2 md:px-4 md:py-2">
        <div className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            className="relative flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-lg p-2.5 text-zinc-300 hover:bg-violet-500/15 md:hidden"
            aria-label="Open navigation sidebar"
          >
            <Menu className="h-[22px] w-[22px] md:h-[18px] md:w-[18px]" />
            {hasUnreadIndicator && (
              <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#9D4EDD] shadow-[0_0_8px_#9D4EDD]" />
            )}
          </button>

          {onBack && (showBackButton || kind === 'dm' || kind === 'voice') && (
            <button
              type="button"
              onClick={onBack}
              title="Back to main server chat"
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#9D4EDD]/35 bg-[#1E1B2E] px-2 py-1 text-[11px] font-semibold text-purple-200 transition hover:border-[#9D4EDD] hover:text-white md:hidden"
              aria-label="Back"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back</span>
            </button>
          )}

          {kind === 'dm' && dmUser ? (
            <UserAvatar user={dmUser} size="sm" />
          ) : kind === 'voice' ? (
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-500/15 text-violet-300">
              <Volume2 className="h-4 w-4" />
            </div>
          ) : kind === 'friends' ? (
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-500/15 text-violet-300">
              <Users className="h-4 w-4" />
            </div>
          ) : kind === 'ai' ? (
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-violet-600/30 to-fuchsia-600/30 text-fuchsia-300">
              <Bot className="h-4 w-4" />
            </div>
          ) : channel?.isPrivate ? (
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-amber-300">
              <Lock className="h-4 w-4" />
            </div>
          ) : kind === 'dm' ? (
            <AtSign className="h-5 w-5 shrink-0 text-violet-400" />
          ) : (
            <Hash className="h-5 w-5 shrink-0 text-violet-400" />
          )}

          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-center gap-2">
              <h1 className="truncate text-[17px] font-semibold text-white md:text-[15px]">
                {title}
              </h1>
              {channel?.isPrivate && (
                <span className="hidden rounded-full border border-amber-400/25 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-300 sm:inline-block">
                  Private
                </span>
              )}
            </div>
            {subtitle && (
              <p className="hidden truncate text-xs text-zinc-400 sm:block">{subtitle}</p>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1 md:gap-1.5">
          {channel?.isPrivate && canManageChannelAccess && onOpenChannelAccess && (
            <button
              type="button"
              onClick={onOpenChannelAccess}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-amber-400/25 bg-amber-500/10 px-2 py-1.5 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/20 sm:px-2.5"
              title="Manage Private Channel Access"
            >
              <Shield className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Access</span>
            </button>
          )}

          {(kind === 'dm' || kind === 'channel') && pinnedCount > 0 && onTogglePinned && (
            <button
              type="button"
              onClick={onTogglePinned}
              title={`Pinned Messages (${pinnedCount})`}
              className="relative hidden min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-lg p-2.5 text-zinc-400 transition hover:bg-violet-500/15 hover:text-[#e0aaff] sm:flex md:min-h-0 md:min-w-0 md:p-1.5"
            >
              <Pin className="h-5 w-5 md:h-4 md:w-4" />
              <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-[#9D4EDD] shadow-[0_0_6px_#9D4EDD]" />
            </button>
          )}

          {(kind === 'dm' || kind === 'channel') && onOpenMediaGallery && (
            <button
              type="button"
              onClick={onOpenMediaGallery}
              title="Media & Clips Gallery"
              className="relative flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-lg p-2.5 text-zinc-400 transition hover:bg-violet-500/15 hover:text-[#e0aaff] md:min-h-0 md:min-w-0 md:p-1.5"
            >
              <ImageIcon className="h-5 w-5 md:h-4 md:w-4" />
              {mediaCount > 0 && (
                <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-[#9D4EDD] shadow-[0_0_6px_#9D4EDD] md:right-0.5 md:top-0.5" />
              )}
            </button>
          )}

          {(kind === 'channel' || kind === 'dm') && onOpenSearchDrawer && (
            <button
              type="button"
              onClick={onOpenSearchDrawer}
              title="Search Messages & Quick Jump"
              className={`relative flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-lg p-2.5 transition md:min-h-0 md:min-w-0 md:p-1.5 ${
                searchDrawerOpen || searchQuery
                  ? 'bg-[#9D4EDD]/25 text-[#e0aaff]'
                  : 'text-zinc-400 hover:bg-violet-500/15 hover:text-[#e0aaff]'
              }`}
            >
              <Search className="h-5 w-5 md:h-4 md:w-4" />
            </button>
          )}

          {(kind === 'dm' || kind === 'channel') && (
            <>
              <button
                type="button"
                onClick={onStartVoiceCall}
                title="Start Audio Call"
                className="flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-lg p-2.5 text-zinc-400 transition hover:bg-violet-500/15 hover:text-violet-200 md:min-h-0 md:min-w-0 md:p-1.5"
              >
                <Phone className="h-5 w-5 md:h-4 md:w-4" />
              </button>
              <button
                type="button"
                onClick={onStartVideoCall}
                title="Start Video Call"
                className="flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-lg p-2.5 text-zinc-400 transition hover:bg-violet-500/15 hover:text-violet-200 md:min-h-0 md:min-w-0 md:p-1.5"
              >
                <Video className="h-5 w-5 md:h-4 md:w-4" />
              </button>
            </>
          )}

          {(kind === 'channel' || kind === 'dm') && !onOpenSearchDrawer && (
            <>
              <button
                type="button"
                onClick={() => setMobileSearchOpen((v) => !v)}
                title="Search messages"
                className={`flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-lg p-2.5 transition sm:hidden ${
                  mobileSearchOpen || searchQuery
                    ? 'bg-violet-500/20 text-violet-200'
                    : 'text-zinc-400 hover:bg-violet-500/15 hover:text-zinc-100'
                }`}
              >
                <Search className="h-5 w-5" />
              </button>

              <div className="relative hidden sm:block">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder="Search messages..."
                  className="w-40 rounded-lg border border-violet-500/20 bg-[#0d0b14] py-1.5 pl-8 pr-7 text-xs text-zinc-100 placeholder:text-zinc-500 transition-all focus:w-56 focus:border-violet-400 focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => onSearchChange('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </>
          )}

          {(kind === 'channel' || kind === 'voice') && (
            <>
              <button
                type="button"
                onClick={onToggleMobileMembers}
                title="Show Members"
                className="flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-lg p-2.5 text-zinc-400 transition hover:bg-violet-500/15 hover:text-zinc-100 lg:hidden"
              >
                <Users className="h-5 w-5" />
              </button>

              <button
                type="button"
                onClick={onToggleMemberList}
                title="Toggle Member List"
                className={`hidden rounded-lg p-1.5 transition lg:inline-flex ${
                  showMemberList
                    ? 'bg-violet-500/20 text-violet-200'
                    : 'text-zinc-400 hover:bg-violet-500/15 hover:text-zinc-100'
                }`}
              >
                <Users className="h-4 w-4" />
              </button>
            </>
          )}
        </div>
      </header>

      {mobileSearchOpen && (kind === 'channel' || kind === 'dm') && (
        <div className="border-t border-violet-500/15 px-3 py-2 sm:hidden">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search messages..."
              autoFocus
              className="w-full rounded-lg border border-violet-500/20 bg-[#0d0b14] py-1.5 pl-8 pr-8 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-violet-400 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => {
                onSearchChange('');
                setMobileSearchOpen(false);
              }}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
