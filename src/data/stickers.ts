export type StickerCategory =
  | 'Reactions'
  | 'Gaming'
  | 'Vibes'
  | 'Cute Pets'
  | 'Pepe/Memes';

export interface StickerItem {
  id: string;
  label: string;
  category: StickerCategory;
  bgFrom: string;
  bgTo: string;
  accent: string;
  badge?: string;
  variant:
    | 'gg'
    | 'fire'
    | 'mindblown'
    | 'hearteyes'
    | 'lol'
    | 'thumbs'
    | 'clutch'
    | 'crown'
    | 'respawn'
    | 'afk'
    | 'levelup'
    | 'boss'
    | 'coffee'
    | 'synth'
    | 'owl'
    | 'party'
    | 'zen'
    | 'moon'
    | 'cat'
    | 'shiba'
    | 'bunny'
    | 'panda'
    | 'fox'
    | 'frog-cozy'
    | 'frog-brain'
    | 'frog-fine'
    | 'frog-violin'
    | 'stonks';
}

export const STICKER_CATEGORIES: StickerCategory[] = [
  'Reactions',
  'Gaming',
  'Vibes',
  'Cute Pets',
  'Pepe/Memes',
];

export const STICKERS: StickerItem[] = [
  // Reactions (6)
  { id: 'react-gg', label: 'GG WP', category: 'Reactions', bgFrom: '#6d28d9', bgTo: '#c026d3', accent: '#f0abfc', badge: 'GG', variant: 'gg' },
  { id: 'react-fire', label: 'Hype Fire', category: 'Reactions', bgFrom: '#ea580c', bgTo: '#e11d48', accent: '#fde047', badge: 'HYPE', variant: 'fire' },
  { id: 'react-mind', label: 'Mind Blown', category: 'Reactions', bgFrom: '#7c3aed', bgTo: '#ec4899', accent: '#67e8f9', badge: 'BOOM', variant: 'mindblown' },
  { id: 'react-love', label: 'Heart Eyes', category: 'Reactions', bgFrom: '#be185d', bgTo: '#fb7185', accent: '#fecdd3', badge: 'LOVE', variant: 'hearteyes' },
  { id: 'react-lol', label: 'LOL Tears', category: 'Reactions', bgFrom: '#0284c7', bgTo: '#6366f1', accent: '#fde047', badge: 'HAHA', variant: 'lol' },
  { id: 'react-pro', label: 'Big Respect', category: 'Reactions', bgFrom: '#059669', bgTo: '#14b8a6', accent: '#a7f3d0', badge: '+100', variant: 'thumbs' },

  // Gaming (6)
  { id: 'game-clutch', label: '1v5 Clutch', category: 'Gaming', bgFrom: '#4338ca', bgTo: '#7e22ce', accent: '#38bdf8', badge: 'CLUTCH', variant: 'clutch' },
  { id: 'game-crown', label: 'Victory Crown', category: 'Gaming', bgFrom: '#b45309', bgTo: '#eab308', accent: '#fef08a', badge: '#1 WIN', variant: 'crown' },
  { id: 'game-respawn', label: 'Ready Up', category: 'Gaming', bgFrom: '#0f766e', bgTo: '#06b6d4', accent: '#99f6e4', badge: 'READY', variant: 'respawn' },
  { id: 'game-afk', label: 'BRB / AFK', category: 'Gaming', bgFrom: '#334155', bgTo: '#4f46e5', accent: '#c4b5fd', badge: 'AFK', variant: 'afk' },
  { id: 'game-lvl', label: 'Level Up', category: 'Gaming', bgFrom: '#16a34a', bgTo: '#22d3ee', accent: '#d9f99d', badge: 'LVL UP', variant: 'levelup' },
  { id: 'game-boss', label: 'Boss Fight', category: 'Gaming', bgFrom: '#991b1b', bgTo: '#9333ea', accent: '#fca5a5', badge: 'BOSS', variant: 'boss' },

  // Vibes (6)
  { id: 'vibe-coffee', label: 'Cozy Coffee', category: 'Vibes', bgFrom: '#78350f', bgTo: '#d97706', accent: '#fde68a', badge: 'CHILL', variant: 'coffee' },
  { id: 'vibe-synth', label: 'Neon Synth', category: 'Vibes', bgFrom: '#4c1d95', bgTo: '#db2777', accent: '#22d3ee', badge: 'VIBE', variant: 'synth' },
  { id: 'vibe-owl', label: 'Night Owl', category: 'Vibes', bgFrom: '#1e1b4b', bgTo: '#4338ca', accent: '#fde047', badge: 'LATE', variant: 'owl' },
  { id: 'vibe-party', label: 'Party Time', category: 'Vibes', bgFrom: '#c026d3', bgTo: '#f97316', accent: '#fef08a', badge: 'PARTY', variant: 'party' },
  { id: 'vibe-zen', label: 'Pure Sparkle', category: 'Vibes', bgFrom: '#0d9488', bgTo: '#6366f1', accent: '#e0f2fe', badge: 'ZEN', variant: 'zen' },
  { id: 'vibe-moon', label: 'Goodnight', category: 'Vibes', bgFrom: '#0f172a', bgTo: '#581c87', accent: '#ddd6fe', badge: 'GN', variant: 'moon' },

  // Cute Pets (5)
  { id: 'pet-cat', label: 'Happy Kitty', category: 'Cute Pets', bgFrom: '#ec4899', bgTo: '#8b5cf6', accent: '#fbcfe8', badge: 'MEOW', variant: 'cat' },
  { id: 'pet-shiba', label: 'Shiba Wink', category: 'Cute Pets', bgFrom: '#d97706', bgTo: '#f59e0b', accent: '#fef3c7', badge: 'BONK', variant: 'shiba' },
  { id: 'pet-bunny', label: 'Boba Bunny', category: 'Cute Pets', bgFrom: '#a855f7', bgTo: '#f472b6', accent: '#fae8ff', badge: 'UWU', variant: 'bunny' },
  { id: 'pet-panda', label: 'Sleepy Panda', category: 'Cute Pets', bgFrom: '#1e293b', bgTo: '#10b981', accent: '#bbf7d0', badge: 'ZZZ', variant: 'panda' },
  { id: 'pet-fox', label: 'Cosmic Fox', category: 'Cute Pets', bgFrom: '#c2410c', bgTo: '#7c3aed', accent: '#fed7aa', badge: 'FLOOF', variant: 'fox' },

  // Pepe/Memes (5)
  { id: 'meme-cozy', label: 'Cozy Frog', category: 'Pepe/Memes', bgFrom: '#15803d', bgTo: '#0d9488', accent: '#bbf7d0', badge: 'COMFY', variant: 'frog-cozy' },
  { id: 'meme-brain', label: 'Big Brain', category: 'Pepe/Memes', bgFrom: '#166534', bgTo: '#6d28d9', accent: '#f5d0fe', badge: '200 IQ', variant: 'frog-brain' },
  { id: 'meme-fine', label: 'This Is Fine', category: 'Pepe/Memes', bgFrom: '#b91c1c', bgTo: '#ea580c', accent: '#fde047', badge: 'FINE', variant: 'frog-fine' },
  { id: 'meme-violin', label: 'Tiny Violin', category: 'Pepe/Memes', bgFrom: '#1e3a8a', bgTo: '#166534', accent: '#93c5fd', badge: 'SADGE', variant: 'frog-violin' },
  { id: 'meme-stonks', label: 'Stonks Up', category: 'Pepe/Memes', bgFrom: '#047857', bgTo: '#2563eb', accent: '#86efac', badge: 'UP', variant: 'stonks' },
];

export function formatStickerMessageToken(stickerId: string): string {
  return `[STICKER:${stickerId}]`;
}

export function extractStickerId(content: string): string | null {
  const match = content.trim().match(/^\[STICKER:([a-zA-Z0-9-]+)\]$/);
  return match ? match[1] : null;
}

export function getStickerById(stickerId: string): StickerItem | undefined {
  return STICKERS.find((s) => s.id === stickerId);
}
