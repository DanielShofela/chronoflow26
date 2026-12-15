import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import type { LocalProfileExtras } from '../types';
import { cn, getInitials, isColorLight } from '../utils';

interface UserAvatarProps {
  user: User | null;
  profileExtras: LocalProfileExtras;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<UserAvatarProps['size']>, string> = {
  sm: 'w-8 h-8 text-xs',
  md: 'w-10 h-10 text-sm',
  lg: 'w-14 h-14 text-lg',
  xl: 'w-20 h-20 text-2xl',
};

export function resolveGooglePhotoUrl(user: User | null): string | null {
  if (!user) return null;
  const googleProvider = user.providerData?.find((p) => p.providerId === 'google.com');
  return googleProvider?.photoURL || null;
}

export function resolveEffectiveAvatarUrl(
  user: User | null,
  profileExtras: LocalProfileExtras
): string | null {
  if (!user) return null;
  if (profileExtras.avatarMode === 'initials') {
    return null;
  }
  if (profileExtras.avatarMode === 'google') {
    return resolveGooglePhotoUrl(user) || user.photoURL || null;
  }
  if (profileExtras.avatarMode === 'custom_url') {
    const candidate = profileExtras.customPhotoUrl.trim() || user.photoURL || '';
    return candidate || null;
  }
  return user.photoURL || null;
}

export function UserAvatar({
  user,
  profileExtras,
  size = 'md',
  className,
}: UserAvatarProps) {
  const displayName = user?.displayName || user?.email?.split('@')[0] || 'Invité';
  const imageUrl = resolveEffectiveAvatarUrl(user, profileExtras);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [imageUrl]);

  const showImage = Boolean(imageUrl) && !imgFailed;
  const bgColor = profileExtras.avatarColor || '#0A74EC';
  const textColor = isColorLight(bgColor) ? '#031B50' : '#FFFFFF';

  return (
    <div
      className={cn(
        'relative rounded-full overflow-hidden flex items-center justify-center font-bold select-none shrink-0 border',
        SIZE_CLASSES[size],
        className
      )}
      style={!showImage ? { backgroundColor: bgColor, color: textColor } : undefined}
      aria-hidden="true"
    >
      {showImage && imageUrl ? (
        <img
          src={imageUrl}
          alt={displayName}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <span>{getInitials(displayName)}</span>
      )}
    </div>
  );
}
