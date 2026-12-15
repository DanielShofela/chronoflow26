import React, { useEffect, useState } from 'react';
import { BRAND_ASSETS, getBrandLogoForTheme } from '../services/brandAssets';
import { cn } from '../utils';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  alt?: string;
}

interface BrandAppIconProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  alt?: string;
}

function useActiveDomTheme(): 'light' | 'dark' {
  const readTheme = (): 'light' | 'dark' => {
    if (typeof document === 'undefined') return 'light';
    return document.documentElement.classList.contains('dark') ? 'dark' : 'light';
  };

  const [activeTheme, setActiveTheme] = useState<'light' | 'dark'>(readTheme);

  useEffect(() => {
    setActiveTheme(readTheme());
    const observer = new MutationObserver(() => {
      setActiveTheme(readTheme());
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });
    return () => observer.disconnect();
  }, []);

  return activeTheme;
}

const logoDimensions: Record<NonNullable<BrandLogoProps['size']>, string> = {
  sm: 'w-[92px] sm:w-[108px] h-7 sm:h-8',
  md: 'w-28 sm:w-32 h-8 sm:h-10',
  lg: 'w-40 sm:w-48 h-12 sm:h-14',
};

/**
 * Displays the official ChronoFlow horizontal logo matching the active theme
 * without altering proportions, adding filters, or introducing background rectangles.
 */
export function BrandLogo({
  size = 'md',
  className,
  alt = 'ChronoFlow',
}: BrandLogoProps) {
  const activeTheme = useActiveDomTheme();
  const src = getBrandLogoForTheme(activeTheme);
  const hasHiddenClass = Boolean(className?.split(/\s+/).includes('hidden'));

  return (
    <span
      className={cn(
        !hasHiddenClass && 'inline-flex',
        'items-center justify-center overflow-hidden select-none shrink-0',
        logoDimensions[size],
        className
      )}
    >
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        decoding="async"
        className="w-full aspect-square object-contain shrink-0 pointer-events-none"
      />
    </span>
  );
}

const iconDimensions: Record<NonNullable<BrandAppIconProps['size']>, string> = {
  sm: 'w-7 h-7',
  md: 'w-11 h-11',
  lg: 'w-14 h-14',
  xl: 'w-16 h-16',
};

/**
 * Displays the official ChronoFlow square rounded app icon strictly for
 * installation prompts, PWA indicators, and app launch surfaces.
 */
export function BrandAppIcon({
  size = 'md',
  className,
  alt = 'Icône ChronoFlow',
}: BrandAppIconProps) {
  return (
    <img
      src={BRAND_ASSETS.appIcon}
      alt={alt}
      referrerPolicy="no-referrer"
      decoding="async"
      className={cn('object-contain shrink-0 select-none', iconDimensions[size], className)}
    />
  );
}
