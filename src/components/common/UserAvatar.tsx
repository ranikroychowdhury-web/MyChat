import { useEffect, useState } from 'react';
import type { UserProfile } from '../../types';
import { getEffectiveStatusDotClass } from './GameStatusBadge';
import { cn } from '../../lib/cn';

interface UserAvatarProps {
  user: Pick<
    UserProfile,
    'avatarColor' | 'avatarInitials' | 'avatarUrl' | 'displayName' | 'status' | 'statusState'
  >;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  showStatus?: boolean;
  speaking?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<UserAvatarProps['size']>, string> = {
  xs: 'h-6 w-6 text-[10px]',
  sm: 'h-8 w-8 text-xs',
  md: 'h-9 w-9 text-xs',
  lg: 'h-12 w-12 text-sm',
  xl: 'h-16 w-16 text-lg',
};

const STATUS_DOT_SIZES: Record<NonNullable<UserAvatarProps['size']>, string> = {
  xs: 'h-2 w-2 border',
  sm: 'h-2.5 w-2.5 border-2',
  md: 'h-3 w-3 border-2',
  lg: 'h-3.5 w-3.5 border-2',
  xl: 'h-4 w-4 border-2',
};

export function UserAvatar({
  user,
  size = 'md',
  showStatus = true,
  speaking = false,
  className,
}: UserAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [user.avatarUrl]);

  const showImage = Boolean(user.avatarUrl && !imgFailed);

  return (
    <div className={cn('relative inline-flex shrink-0 select-none', className)}>
      <div
        className={cn(
          'flex items-center justify-center overflow-hidden rounded-full bg-gradient-to-br font-semibold text-white shadow-inner',
          user.avatarColor,
          SIZE_CLASSES[size],
          speaking && 'ring-2 ring-violet-400 voice-speaking'
        )}
        aria-label={user.displayName}
      >
        {showImage ? (
          <img
            src={user.avatarUrl}
            alt={user.displayName}
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          user.avatarInitials
        )}
      </div>
      {showStatus && (
        <span
          className={cn(
            'absolute -bottom-0.5 -right-0.5 rounded-full border-[#12101a]',
            getEffectiveStatusDotClass(user),
            STATUS_DOT_SIZES[size]
          )}
          title={user.statusState || user.status}
        />
      )}
    </div>
  );
}
