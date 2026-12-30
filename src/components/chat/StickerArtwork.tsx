import type { StickerItem } from '../../data/stickers';
import { cn } from '../../lib/cn';

function renderStickerGlyph(sticker: StickerItem) {
  switch (sticker.variant) {
    case 'gg':
      return (
        <g>
          <path d="M36 52h56l-6 26c-2 10-12 16-22 16s-20-6-22-16l-6-26z" fill="#fff" fillOpacity="0.95" />
          <path d="M26 56h12v14c-8 0-12-5-12-14zm76 0H90v14c8 0 12-5 12-14z" fill={sticker.accent} />
          <rect x="58" y="92" width="12" height="10" rx="2" fill="#fff" />
          <rect x="46" y="101" width="36" height="7" rx="3.5" fill={sticker.accent} />
        </g>
      );
    case 'fire':
      return (
        <g>
          <path
            d="M66 22c6 14-8 20-8 32 0 7 6 12 11 12 5 0 8-5 8-12 9 8 15 20 15 32 0 16-12 26-28 26s-28-11-28-27c0-18 14-27 16-43 2-8 7-15 14-20z"
            fill="#fff"
            fillOpacity="0.95"
          />
          <path
            d="M64 56c5 8-3 14-3 22 0 5 4 9 8 9 5 0 8-4 8-10 4 5 6 10 6 16 0 10-8 17-19 17s-19-7-19-17c0-11 8-18 11-29 2-4 5-6 8-8z"
            fill={sticker.accent}
          />
        </g>
      );
    case 'mindblown':
      return (
        <g>
          <circle cx="64" cy="72" r="24" fill="#fff" fillOpacity="0.94" />
          <path d="M34 42l12 10m48-10L82 52M64 26v16m-22 8l-10-4m64 4l10-4" stroke={sticker.accent} strokeWidth="5" strokeLinecap="round" />
          <circle cx="55" cy="70" r="3.5" fill="#1e1b4b" />
          <circle cx="73" cy="70" r="3.5" fill="#1e1b4b" />
          <ellipse cx="64" cy="83" rx="6" ry="7" fill="#1e1b4b" />
        </g>
      );
    case 'hearteyes':
      return (
        <g>
          <circle cx="64" cy="68" r="28" fill="#fff" fillOpacity="0.95" />
          <path d="M48 59c0-4 5-6 8-2 3-4 8-2 8 2 0 5-8 10-8 10s-8-5-8-10zm18 0c0-4 5-6 8-2 3-4 8-2 8 2 0 5-8 10-8 10s-8-5-8-10z" fill="#e11d48" />
          <path d="M51 77c4 7 22 7 26 0" stroke="#1e1b4b" strokeWidth="4" strokeLinecap="round" fill="none" />
        </g>
      );
    case 'lol':
      return (
        <g>
          <circle cx="64" cy="68" r="28" fill="#fff" fillOpacity="0.95" />
          <path d="M47 58l9 4-9 4m34-8l-9 4 9 4" stroke="#1e1b4b" strokeWidth="3.8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <path d="M48 75c5 11 27 11 32 0H48z" fill="#1e1b4b" />
          <ellipse cx="42" cy="70" rx="4" ry="7" fill="#38bdf8" />
          <ellipse cx="86" cy="70" rx="4" ry="7" fill="#38bdf8" />
        </g>
      );
    case 'thumbs':
      return (
        <g>
          <rect x="34" y="64" width="16" height="32" rx="5" fill={sticker.accent} />
          <path d="M52 64l10-22c2-4 8-3 8 3v14h18c5 0 9 4 8 9l-3 18c-1 5-5 9-10 9H52V64z" fill="#fff" fillOpacity="0.96" />
        </g>
      );
    case 'clutch':
      return (
        <g>
          <circle cx="64" cy="66" r="26" stroke="#fff" strokeWidth="5" fill="none" />
          <circle cx="64" cy="66" r="14" stroke={sticker.accent} strokeWidth="4" fill="none" />
          <path d="M64 30v14m0 44v14M28 66h14m44 0h14" stroke="#fff" strokeWidth="4.5" strokeLinecap="round" />
          <circle cx="64" cy="66" r="5" fill={sticker.accent} />
        </g>
      );
    case 'crown':
      return (
        <g>
          <path d="M30 88L38 46l18 16 8-22 8 22 18-16 8 42H30z" fill="#fff" fillOpacity="0.96" />
          <rect x="30" y="91" width="68" height="9" rx="4" fill={sticker.accent} />
          <circle cx="64" cy="36" r="4" fill={sticker.accent} />
          <circle cx="38" cy="43" r="3.5" fill={sticker.accent} />
          <circle cx="90" cy="43" r="3.5" fill={sticker.accent} />
        </g>
      );
    case 'respawn':
      return (
        <g>
          <rect x="28" y="48" width="72" height="40" rx="18" fill="#fff" fillOpacity="0.95" />
          <path d="M44 68h14m-7-7v14" stroke="#0f766e" strokeWidth="5" strokeLinecap="round" />
          <circle cx="77" cy="63" r="4" fill="#ec4899" />
          <circle cx="85" cy="71" r="4" fill="#6366f1" />
        </g>
      );
    case 'afk':
      return (
        <g>
          <rect x="30" y="42" width="68" height="46" rx="12" fill="#fff" fillOpacity="0.94" />
          <path d="M48 56h18l-18 18h18m8-14h10l-10 10h10" stroke="#4338ca" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </g>
      );
    case 'levelup':
      return (
        <g>
          <path d="M64 28l28 30H75v34H53V58H36l28-30z" fill="#fff" fillOpacity="0.96" />
          <path d="M36 96h56" stroke={sticker.accent} strokeWidth="6" strokeLinecap="round" />
        </g>
      );
    case 'boss':
      return (
        <g>
          <path d="M38 66c0-17 12-28 26-28s26 11 26 28v18c0 6-5 10-12 10H50c-7 0-12-4-12-10V66z" fill="#fff" fillOpacity="0.95" />
          <path d="M38 56l-10-16 18 8m44 8l10-16-18 8" fill={sticker.accent} />
          <path d="M48 64l10 6m22-6l-10 6" stroke="#991b1b" strokeWidth="4.5" strokeLinecap="round" />
          <path d="M50 82h28" stroke="#1e1b4b" strokeWidth="4" strokeLinecap="round" />
        </g>
      );
    case 'coffee':
      return (
        <g>
          <path d="M38 56h42v24c0 11-9 18-21 18s-21-7-21-18V56z" fill="#fff" fillOpacity="0.96" />
          <path d="M80 61h8c6 0 9 4 9 9s-3 9-9 9h-8" stroke="#fff" strokeWidth="5" fill="none" strokeLinecap="round" />
          <path d="M48 44c0-5 5-7 5-12m12 12c0-5 5-7 5-12" stroke={sticker.accent} strokeWidth="4" strokeLinecap="round" fill="none" />
        </g>
      );
    case 'synth':
      return (
        <g>
          <circle cx="64" cy="58" r="24" fill={sticker.accent} />
          <rect x="28" y="64" width="72" height="6" fill="#4c1d95" />
          <rect x="30" y="74" width="68" height="5" fill="#fff" fillOpacity="0.9" />
          <path d="M26 92l20-12 18 10 18-10 20 12" stroke="#fff" strokeWidth="4.5" fill="none" strokeLinecap="round" />
        </g>
      );
    case 'owl':
      return (
        <g>
          <ellipse cx="64" cy="68" rx="25" ry="28" fill="#fff" fillOpacity="0.95" />
          <circle cx="54" cy="62" r="8" fill="#1e1b4b" />
          <circle cx="74" cy="62" r="8" fill="#1e1b4b" />
          <circle cx="55" cy="61" r="3" fill={sticker.accent} />
          <circle cx="75" cy="61" r="3" fill={sticker.accent} />
          <path d="M60 72l4 6 4-6h-8z" fill="#f59e0b" />
        </g>
      );
    case 'party':
      return (
        <g>
          <path d="M36 96l16-48 32 32-48 16z" fill="#fff" fillOpacity="0.96" />
          <circle cx="82" cy="40" r="5" fill={sticker.accent} />
          <circle cx="62" cy="34" r="4" fill="#38bdf8" />
          <circle cx="94" cy="62" r="4.5" fill="#fde047" />
          <path d="M74 52c8-8 14-6 18-12" stroke={sticker.accent} strokeWidth="4" strokeLinecap="round" fill="none" />
        </g>
      );
    case 'zen':
      return (
        <g>
          <path d="M64 28l9 26 26 9-26 9-9 26-9-26-26-9 26-9 9-26z" fill="#fff" fillOpacity="0.96" />
          <circle cx="90" cy="40" r="5" fill={sticker.accent} />
          <circle cx="38" cy="88" r="4" fill={sticker.accent} />
        </g>
      );
    case 'moon':
      return (
        <g>
          <path d="M74 36c-15 3-26 16-26 32s11 29 26 32c-18 4-36-9-38-28-2-19 13-36 32-36h6z" fill="#fff" fillOpacity="0.95" />
          <circle cx="84" cy="46" r="4" fill={sticker.accent} />
          <circle cx="90" cy="68" r="3" fill={sticker.accent} />
        </g>
      );
    case 'cat':
      return (
        <g>
          <path d="M36 52l6-18 14 10h16l14-10 6 18v24c0 13-12 22-28 22S36 89 36 76V52z" fill="#fff" fillOpacity="0.96" />
          <circle cx="53" cy="65" r="4" fill="#1e1b4b" />
          <circle cx="75" cy="65" r="4" fill="#1e1b4b" />
          <path d="M58 74c3 3 6 0 6-2 0 2 3 5 6 2" stroke="#ec4899" strokeWidth="3.5" strokeLinecap="round" fill="none" />
        </g>
      );
    case 'shiba':
      return (
        <g>
          <path d="M36 52l8-18 14 10h12l14-10 8 18v22c0 14-12 24-28 24S36 88 36 74V52z" fill="#fef3c7" />
          <ellipse cx="64" cy="76" rx="18" ry="14" fill="#fff" />
          <circle cx="53" cy="63" r="4" fill="#1e1b4b" />
          <path d="M70 63c3-3 7-3 9 0" stroke="#1e1b4b" strokeWidth="3.5" strokeLinecap="round" fill="none" />
          <circle cx="64" cy="72" r="4" fill="#1e1b4b" />
        </g>
      );
    case 'bunny':
      return (
        <g>
          <ellipse cx="52" cy="42" rx="7" ry="18" fill="#fff" />
          <ellipse cx="76" cy="42" rx="7" ry="18" fill="#fff" />
          <circle cx="64" cy="72" r="24" fill="#fff" fillOpacity="0.96" />
          <circle cx="55" cy="70" r="3.5" fill="#1e1b4b" />
          <circle cx="73" cy="70" r="3.5" fill="#1e1b4b" />
          <circle cx="48" cy="76" r="4" fill="#f472b6" fillOpacity="0.6" />
          <circle cx="80" cy="76" r="4" fill="#f472b6" fillOpacity="0.6" />
        </g>
      );
    case 'panda':
      return (
        <g>
          <circle cx="42" cy="48" r="9" fill="#0f172a" />
          <circle cx="86" cy="48" r="9" fill="#0f172a" />
          <circle cx="64" cy="68" r="26" fill="#fff" />
          <ellipse cx="53" cy="65" rx="7" ry="6" fill="#0f172a" />
          <ellipse cx="75" cy="65" rx="7" ry="6" fill="#0f172a" />
          <circle cx="54" cy="64" r="2" fill="#fff" />
          <circle cx="74" cy="64" r="2" fill="#fff" />
          <circle cx="64" cy="74" r="3.5" fill="#0f172a" />
        </g>
      );
    case 'fox':
      return (
        <g>
          <path d="M34 46l10-14 14 14h12l14-14 10 14-6 30-24 20-24-20-6-30z" fill="#fb923c" />
          <path d="M40 66l24 28 24-28-24 10-24-10z" fill="#fff" />
          <circle cx="53" cy="62" r="3.5" fill="#1e1b4b" />
          <circle cx="75" cy="62" r="3.5" fill="#1e1b4b" />
          <circle cx="64" cy="74" r="4" fill="#1e1b4b" />
        </g>
      );
    case 'frog-cozy':
    case 'frog-brain':
    case 'frog-fine':
    case 'frog-violin':
      return (
        <g>
          <circle cx="50" cy="52" r="11" fill="#86efac" />
          <circle cx="78" cy="52" r="11" fill="#86efac" />
          <ellipse cx="64" cy="72" rx="28" ry="22" fill="#4ade80" />
          <circle cx="50" cy="52" r="5.5" fill="#fff" />
          <circle cx="78" cy="52" r="5.5" fill="#fff" />
          <circle cx="51" cy="52" r="2.8" fill="#0f172a" />
          <circle cx="79" cy="52" r="2.8" fill="#0f172a" />
          {sticker.variant === 'frog-brain' ? (
            <ellipse cx="64" cy="40" rx="18" ry="9" fill="#f5d0fe" />
          ) : sticker.variant === 'frog-fine' ? (
            <path d="M52 78h24" stroke="#7f1d1d" strokeWidth="4" strokeLinecap="round" />
          ) : sticker.variant === 'frog-violin' ? (
            <path d="M52 82c6-6 18-6 24 0" stroke="#1e293b" strokeWidth="4" strokeLinecap="round" fill="none" />
          ) : (
            <path d="M51 77c7 6 19 6 26 0" stroke="#064e3b" strokeWidth="4" strokeLinecap="round" fill="none" />
          )}
        </g>
      );
    case 'stonks':
      return (
        <g>
          <path d="M30 88l22-22 14 12 28-34" stroke="#86efac" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <path d="M78 44h18v18" stroke="#86efac" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </g>
      );
  }
}

export function StickerArtwork({
  sticker,
  size = 'lg',
  className,
}: {
  sticker: StickerItem;
  size?: 'sm' | 'lg';
  className?: string;
}) {
  const gradId = `sticker-grad-${sticker.id}-${size}`;
  return (
    <div
      className={cn(
        'group/sticker relative inline-flex select-none items-center justify-center transition-transform duration-200 hover:scale-105',
        size === 'lg' ? 'h-32 w-32' : 'h-16 w-16',
        className
      )}
      title={sticker.label}
    >
      <svg
        viewBox="0 0 128 128"
        className="h-full w-full drop-shadow-[0_8px_18px_rgba(109,40,217,0.35)]"
      >
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={sticker.bgFrom} />
            <stop offset="100%" stopColor={sticker.bgTo} />
          </linearGradient>
        </defs>
        <rect
          x="6"
          y="6"
          width="116"
          height="116"
          rx="28"
          fill={`url(#${gradId})`}
          stroke="rgba(255,255,255,0.22)"
          strokeWidth="3"
        />
        {renderStickerGlyph(sticker)}
        {sticker.badge && (
          <g transform="translate(64 111)">
            <rect
              x="-30"
              y="-12"
              width="60"
              height="20"
              rx="10"
              fill="rgba(12, 10, 22, 0.85)"
              stroke="rgba(255,255,255,0.25)"
              strokeWidth="1.5"
            />
            <text
              x="0"
              y="2"
              textAnchor="middle"
              fontSize="10.5"
              fontWeight="800"
              fontFamily="system-ui, sans-serif"
              fill={sticker.accent}
            >
              {sticker.badge}
            </text>
          </g>
        )}
      </svg>
    </div>
  );
}
