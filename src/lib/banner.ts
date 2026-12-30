import type { CSSProperties } from 'react';

export interface BannerPreset {
  id: string;
  label: string;
  value: string;
}

export const BANNER_COLOR_PRESETS: BannerPreset[] = [
  {
    id: 'obsidian',
    label: 'Obsidian',
    value: 'linear-gradient(135deg, #121218 0%, #1E1B2E 100%)',
  },
  {
    id: 'electric-violet',
    label: 'Electric Violet',
    value: 'linear-gradient(135deg, #6d28d9 0%, #9D4EDD 100%)',
  },
  {
    id: 'cyber-cyan',
    label: 'Cyber Cyan',
    value: 'linear-gradient(135deg, #0891b2 0%, #06B6D4 100%)',
  },
  {
    id: 'crimson-sunset',
    label: 'Crimson Sunset',
    value: 'linear-gradient(135deg, #be123c 0%, #f97316 100%)',
  },
  {
    id: 'gold-royale',
    label: 'Gold Royale',
    value: 'linear-gradient(135deg, #b45309 0%, #F59E0B 100%)',
  },
];

export function getBannerPresentation(
  bannerColor?: string,
  bannerUrl?: string
): { className?: string; style?: CSSProperties } {
  const cleanUrl = bannerUrl?.trim();
  if (cleanUrl) {
    return {
      style: {
        backgroundImage: `url("${cleanUrl}")`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      },
    };
  }

  const cleanColor = bannerColor?.trim();
  if (cleanColor?.startsWith('from-')) {
    return {
      className: `bg-gradient-to-r ${cleanColor}`,
    };
  }

  return {
    style: {
      background: cleanColor || '#5865F2',
    },
  };
}
