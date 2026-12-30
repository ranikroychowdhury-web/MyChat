import { useState } from 'react';
import {
  STICKERS,
  STICKER_CATEGORIES,
  type StickerCategory,
} from '../../data/stickers';
import { StickerArtwork } from './StickerArtwork';
import { cn } from '../../lib/cn';

interface StickerPickerProps {
  open: boolean;
  onSelectSticker: (stickerId: string) => void;
}

export function StickerPicker({ open, onSelectSticker }: StickerPickerProps) {
  const [activeCategory, setActiveCategory] =
    useState<StickerCategory>('Reactions');

  if (!open) return null;

  const filtered = STICKERS.filter((s) => s.category === activeCategory);

  return (
    <div className="absolute bottom-12 right-0 z-30 w-80 overflow-hidden rounded-2xl border border-violet-500/30 bg-[#151123] shadow-2xl sm:w-96">
      <div className="border-b border-violet-500/15 bg-[#110d1c] px-3 py-2">
        <div className="flex flex-wrap gap-1">
          {STICKER_CATEGORIES.map((category) => (
            <button
              key={category}
              type="button"
              onClick={() => setActiveCategory(category)}
              className={cn(
                'rounded-lg px-2 py-1 text-[11px] font-semibold transition',
                activeCategory === category
                  ? 'bg-violet-600 text-white'
                  : 'text-zinc-400 hover:bg-violet-500/15 hover:text-zinc-200'
              )}
            >
              {category}
            </button>
          ))}
        </div>
      </div>

      <div className="grid max-h-64 grid-cols-3 gap-2 overflow-y-auto p-3 sm:grid-cols-4">
        {filtered.map((sticker) => (
          <button
            key={sticker.id}
            type="button"
            onClick={() => onSelectSticker(sticker.id)}
            className="flex flex-col items-center gap-1 rounded-xl border border-transparent bg-[#1b162d] p-2 transition hover:border-violet-400/50 hover:bg-violet-600/20"
          >
            <StickerArtwork sticker={sticker} size="sm" />
            <span className="max-w-full truncate text-[10px] font-medium text-zinc-300">
              {sticker.label}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
