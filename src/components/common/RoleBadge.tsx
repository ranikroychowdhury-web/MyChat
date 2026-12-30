import { Crown, Shield, ShieldCheck, Star } from 'lucide-react';
import type { ServerRole } from '../../types';
import { cn } from '../../lib/cn';

export const ASSIGNABLE_SERVER_ROLES: Array<{
  value: Extract<ServerRole, 'Moderator' | 'VIP' | 'Member'>;
  label: string;
}> = [
  { value: 'Moderator', label: 'Moderator' },
  { value: 'VIP', label: 'VIP / Squad' },
  { value: 'Member', label: 'Member' },
];

export const SERVER_ROLE_ORDER: ServerRole[] = [
  'Owner',
  'Admin',
  'Moderator',
  'VIP',
  'Member',
];

export function getRolePriority(role?: ServerRole): number {
  const idx = SERVER_ROLE_ORDER.indexOf(role ?? 'Member');
  return idx === -1 ? SERVER_ROLE_ORDER.length : idx;
}

export function getRoleUsernameClass(role?: ServerRole): string {
  switch (role) {
    case 'Owner':
      return 'text-[#FBBF24]';
    case 'Admin':
      return 'text-fuchsia-300';
    case 'Moderator':
      return 'text-[#22D3EE]';
    case 'VIP':
      return 'text-[#d8b4fe]';
    default:
      return 'text-white';
  }
}

interface RoleBadgeProps {
  role?: ServerRole;
  size?: 'xs' | 'sm';
}

export function RoleBadge({ role, size = 'xs' }: RoleBadgeProps) {
  if (!role || role === 'Member') return null;

  const sizeClass =
    size === 'sm'
      ? 'px-2 py-0.5 text-[11px] gap-1'
      : 'px-1.5 py-0.5 text-[9px] gap-0.5';
  const iconClass = size === 'sm' ? 'h-3 w-3 shrink-0' : 'h-2.5 w-2.5 shrink-0';

  if (role === 'Owner') {
    return (
      <span
        className={cn(
          'inline-flex shrink-0 items-center rounded-md border border-[#F59E0B]/60 bg-[#F59E0B]/15 font-bold uppercase tracking-wider text-[#FBBF24] shadow-[0_0_12px_rgba(245,158,11,0.35)]',
          sizeClass
        )}
      >
        <Crown className={iconClass} />
        OWNER
      </span>
    );
  }

  if (role === 'Moderator') {
    return (
      <span
        className={cn(
          'inline-flex shrink-0 items-center rounded-md border border-[#06B6D4]/60 bg-[#06B6D4]/15 font-bold uppercase tracking-wider text-[#22D3EE] shadow-[0_0_12px_rgba(6,182,212,0.32)]',
          sizeClass
        )}
      >
        <Shield className={iconClass} />
        MOD
      </span>
    );
  }

  if (role === 'VIP') {
    return (
      <span
        className={cn(
          'inline-flex shrink-0 items-center rounded-md border border-[#9D4EDD]/70 bg-[#9D4EDD]/20 font-bold uppercase tracking-wider text-[#e0aaff] shadow-[0_0_12px_rgba(157,78,221,0.45)]',
          sizeClass
        )}
      >
        <Star className={cn(iconClass, 'fill-[#9D4EDD]/50')} />
        VIP
      </span>
    );
  }

  if (role === 'Admin') {
    return (
      <span
        className={cn(
          'inline-flex shrink-0 items-center rounded-md border border-fuchsia-500/50 bg-fuchsia-500/15 font-bold uppercase tracking-wider text-fuchsia-300',
          sizeClass
        )}
      >
        <ShieldCheck className={iconClass} />
        ADMIN
      </span>
    );
  }

  return null;
}
