import type { ReactNode } from 'react';
import { ArrowLeft, Menu } from 'lucide-react';
import { cn } from '../../lib/cn';

interface HubHeaderProps {
  title: string;
  subtitle: string;
  icon: ReactNode;
  iconWrapperClass?: string;
  onBack: () => void;
  onOpenMobileMenu: () => void;
  hasUnreadIndicator?: boolean;
  rightSlot?: ReactNode;
}

export function HubHeader({
  title,
  subtitle,
  icon,
  iconWrapperClass = 'bg-[#9D4EDD]/20 text-[#e0aaff]',
  onBack,
  onOpenMobileMenu,
  hasUnreadIndicator = false,
  rightSlot,
}: HubHeaderProps) {
  return (
    <div
      className="safe-area-top w-full max-w-full min-w-0 shrink-0 overflow-hidden border-b border-violet-500/15 bg-[#151221]/95 backdrop-blur-md"
      style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
    >
      <header className="flex h-14 w-full max-w-full min-w-0 items-center justify-between gap-2 px-3 sm:px-5">
        <div className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            className="relative shrink-0 rounded-lg p-1.5 text-zinc-300 hover:bg-violet-500/15 md:hidden"
            aria-label="Open navigation sidebar"
          >
            <Menu className="h-5 w-5" />
            {hasUnreadIndicator && (
              <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-[#9D4EDD] shadow-[0_0_8px_#9D4EDD]" />
            )}
          </button>

          <button
            type="button"
            onClick={onBack}
            className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-[#9D4EDD]/40 bg-[#1E1B2E] px-2.5 py-1 text-xs font-semibold text-purple-200 transition hover:border-[#9D4EDD] hover:text-white"
            title="Back to #general chat"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back</span>
          </button>

          <div
            className={cn(
              'hidden h-8 w-8 shrink-0 items-center justify-center rounded-xl sm:flex',
              iconWrapperClass
            )}
          >
            {icon}
          </div>

          <div className="min-w-0 flex-1">
            <h1 className="truncate text-sm font-bold text-white sm:text-base">{title}</h1>
            <p className="hidden truncate text-[11px] text-zinc-400 sm:block">{subtitle}</p>
          </div>
        </div>

        {rightSlot && <div className="flex shrink-0 items-center gap-2">{rightSlot}</div>}
      </header>
    </div>
  );
}
