import {
  Bookmark,
  Compass,
  Download,
  Gamepad2,
  Info,
  MessageSquareHeart,
  Plus,
  Sparkles,
  Trophy,
} from 'lucide-react';
import type { MainNavigationView, Server } from '../../types';
import { cn } from '../../lib/cn';

interface ServerSidebarProps {
  servers: Server[];
  activeView: MainNavigationView;
  activeServerId: string;
  totalDmUnread: number;
  canInstallPwa?: boolean;
  onInstallPwa?: () => void;
  onSelectHome: () => void;
  onSelectServer: (serverId: string) => void;
  onSelectDiscover: () => void;
  onSelectView?: (view: MainNavigationView) => void;
  onOpenCreateServer: () => void;
  onOpenAuthPreview: () => void;
}

const HUB_RAIL_ITEMS: Array<{
  view: Extract<MainNavigationView, 'scrims' | 'arcade' | 'bot-studio' | 'vault'>;
  label: string;
  Icon: typeof Trophy;
  pillColor: string;
  inactiveColor: string;
  activeClass: string;
  hoverClass: string;
}> = [
  {
    view: 'scrims',
    label: 'Scrims & Tournaments',
    Icon: Trophy,
    pillColor: 'bg-[#F59E0B] shadow-[0_0_12px_#F59E0B]',
    inactiveColor: 'text-[#F59E0B]',
    activeClass:
      'rounded-2xl bg-[#F59E0B] text-black ring-2 ring-[#F59E0B]/50 shadow-[0_0_18px_rgba(245,158,11,0.45)]',
    hoverClass: 'hover:bg-[#F59E0B] hover:text-black',
  },
  {
    view: 'arcade',
    label: 'Squad Arcade',
    Icon: Gamepad2,
    pillColor: 'bg-[#06B6D4] shadow-[0_0_12px_#06B6D4]',
    inactiveColor: 'text-[#06B6D4]',
    activeClass:
      'rounded-2xl bg-[#06B6D4] text-black ring-2 ring-[#06B6D4]/50 shadow-[0_0_18px_rgba(6,182,212,0.45)]',
    hoverClass: 'hover:bg-[#06B6D4] hover:text-black',
  },
  {
    view: 'bot-studio',
    label: 'AI Coach & Bot Studio',
    Icon: Sparkles,
    pillColor: 'bg-[#9D4EDD] shadow-[0_0_12px_#9D4EDD]',
    inactiveColor: 'text-[#9D4EDD]',
    activeClass:
      'rounded-2xl bg-[#9D4EDD] text-white ring-2 ring-[#c77dff]/60 shadow-[0_0_18px_rgba(157,78,221,0.55)]',
    hoverClass: 'hover:bg-[#9D4EDD] hover:text-white',
  },
  {
    view: 'vault',
    label: 'Saved Vault & Game UIDs',
    Icon: Bookmark,
    pillColor: 'bg-[#EC4899] shadow-[0_0_12px_#EC4899]',
    inactiveColor: 'text-[#EC4899]',
    activeClass:
      'rounded-2xl bg-[#EC4899] text-white ring-2 ring-[#EC4899]/50 shadow-[0_0_18px_rgba(236,72,153,0.45)]',
    hoverClass: 'hover:bg-[#EC4899] hover:text-white',
  },
];

export function ServerSidebar({
  servers,
  activeView,
  activeServerId,
  totalDmUnread,
  canInstallPwa,
  onInstallPwa,
  onSelectHome,
  onSelectServer,
  onSelectDiscover,
  onSelectView,
  onOpenCreateServer,
  onOpenAuthPreview,
}: ServerSidebarProps) {
  return (
    <aside className="flex h-full w-[72px] max-w-[72px] shrink-0 flex-col items-center overflow-hidden border-r border-violet-500/15 bg-[#0d0b14] py-3">
      {/* Home / Direct Messages */}
      <div className="relative mb-2 flex w-full items-center justify-center">
        {activeView === 'home' && (
          <span className="absolute left-0 h-8 w-1 rounded-r-full bg-violet-400 shadow-[0_0_12px_#a78bfa]" />
        )}
        <button
          type="button"
          onClick={onSelectHome}
          title="Direct Messages & Friends"
          className={cn(
            'group relative flex h-12 w-12 items-center justify-center transition-all duration-200',
            activeView === 'home'
              ? 'rounded-2xl bg-gradient-to-br from-violet-600 to-fuchsia-600 text-white shadow-lg shadow-violet-600/30'
              : 'rounded-[24px] bg-[#1a1628] text-violet-300 hover:rounded-2xl hover:bg-violet-600 hover:text-white'
          )}
        >
          <MessageSquareHeart className="h-5 w-5" />
          {totalDmUnread > 0 && (
            <span className="absolute -bottom-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-[#0d0b14] bg-fuchsia-500 px-1 text-[10px] font-bold text-white">
              {totalDmUnread}
            </span>
          )}
        </button>
      </div>

      <div className="my-1.5 h-px w-8 bg-violet-500/20" />

      {/* Server List & Quick-Access Hubs */}
      <div className="flex w-full flex-1 flex-col items-center gap-2.5 overflow-y-auto overflow-x-hidden py-1 no-scrollbar">
        {servers.map((server) => {
          const isActive = activeView === 'server' && activeServerId === server.id;
          return (
            <div key={server.id} className="relative flex w-full items-center justify-center">
              {isActive ? (
                <span className="absolute left-0 h-9 w-1 rounded-r-full bg-violet-400 shadow-[0_0_12px_#a78bfa]" />
              ) : server.unreadCount ? (
                <span className="absolute left-0 h-2.5 w-1 rounded-r-full bg-violet-300/80" />
              ) : null}

              <button
                type="button"
                onClick={() => onSelectServer(server.id)}
                title={server.name}
                className={cn(
                  'relative flex h-12 w-12 items-center justify-center overflow-hidden text-sm font-bold tracking-tight transition-all duration-200',
                  isActive
                    ? `rounded-2xl bg-gradient-to-br ${server.iconColor} text-white shadow-lg shadow-violet-700/30`
                    : 'rounded-[24px] bg-[#1a1628] text-zinc-200 hover:rounded-2xl hover:bg-violet-600/80 hover:text-white'
                )}
              >
                {server.iconUrl ? (
                  <img
                    src={server.iconUrl}
                    alt={server.name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  server.shortName
                )}
                {server.unreadCount && !isActive ? (
                  <span className="absolute -bottom-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-[#0d0b14] bg-violet-500 px-1 text-[10px] font-bold text-white">
                    {server.unreadCount}
                  </span>
                ) : null}
              </button>
            </div>
          );
        })}

        {/* Create / Join Server */}
        <button
          type="button"
          onClick={onOpenCreateServer}
          title="Create or Join a Server"
          className="mt-1 flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-dashed border-violet-500/35 bg-[#161224] text-violet-400 transition-all duration-200 hover:rounded-2xl hover:border-violet-400 hover:bg-violet-600 hover:text-white"
        >
          <Plus className="h-5 w-5" />
        </button>

        {/* Discover Public Servers & Live Lobbies */}
        <div className="relative flex w-full shrink-0 items-center justify-center">
          {activeView === 'discover' && (
            <span className="absolute left-0 h-9 w-1 rounded-r-full bg-[#23A55A] shadow-[0_0_12px_#23A55A]" />
          )}
          <button
            type="button"
            onClick={onSelectDiscover}
            title="Discover Servers & Live Lobbies"
            className={cn(
              'flex h-12 w-12 shrink-0 items-center justify-center transition-all duration-200',
              activeView === 'discover'
                ? 'rounded-2xl bg-[#23A55A] text-white ring-2 ring-[#9D4EDD]/60 shadow-[0_0_18px_rgba(35,165,90,0.45)]'
                : 'rounded-full bg-[#161224] text-emerald-400 hover:rounded-2xl hover:bg-[#23A55A] hover:text-white'
            )}
          >
            <Compass className="h-5 w-5" />
          </button>
        </div>

        <div className="my-1 h-[2px] w-8 shrink-0 rounded-full bg-white/10" />

        {/* 4 Dedicated Feature Hub Icons */}
        {HUB_RAIL_ITEMS.map(({ view, label, Icon, pillColor, inactiveColor, activeClass, hoverClass }) => {
          const isActive = activeView === view;
          return (
            <div key={view} className="group relative flex w-full shrink-0 items-center justify-center">
              {isActive && (
                <span className={cn('absolute left-0 h-9 w-1 rounded-r-full', pillColor)} />
              )}
              <button
                type="button"
                onClick={() => onSelectView?.(view)}
                title={label}
                aria-label={label}
                className={cn(
                  'flex h-12 w-12 shrink-0 items-center justify-center transition-all duration-200',
                  isActive
                    ? activeClass
                    : cn('rounded-full bg-[#161224]', inactiveColor, 'hover:rounded-2xl', hoverClass)
                )}
              >
                <Icon className="h-5 w-5" />
              </button>
            </div>
          );
        })}

        <div className="my-1 h-[2px] w-8 shrink-0 rounded-full bg-white/10" />

        {/* About MyChat & Founder (directly below pink Bookmark / Vault icon) */}
        <div className="group relative flex w-full shrink-0 items-center justify-center">
          {activeView === 'about' && (
            <span className="absolute left-0 h-9 w-1 rounded-r-full bg-[#9D4EDD] shadow-[0_0_12px_#9D4EDD]" />
          )}
          <button
            type="button"
            onClick={() => onSelectView?.('about')}
            title="About"
            aria-label="About"
            className={cn(
              'flex h-12 w-12 shrink-0 items-center justify-center transition-all duration-200',
              activeView === 'about'
                ? 'rounded-2xl bg-[#9D4EDD] text-white ring-2 ring-[#c77dff]/60 shadow-[0_0_18px_rgba(157,78,221,0.55)]'
                : 'rounded-full bg-[#161224] text-[#9D4EDD] hover:rounded-2xl hover:bg-[#9D4EDD] hover:text-white'
            )}
          >
            <Info className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Quick Auth / Install App */}
      <div className="mt-2 flex flex-col items-center gap-2 border-t border-violet-500/15 pt-2">
        {canInstallPwa && onInstallPwa && (
          <button
            type="button"
            onClick={onInstallPwa}
            title="Install MyChat App"
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-600/25 text-violet-200 transition hover:bg-violet-600 hover:text-white"
          >
            <Download className="h-4 w-4" />
          </button>
        )}
        <button
          type="button"
          onClick={onOpenAuthPreview}
          title="Account & Settings"
          className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#1a1628] text-violet-300 transition hover:bg-violet-600/30 hover:text-white"
        >
          <Sparkles className="h-4 w-4" />
        </button>
      </div>
    </aside>
  );
}
