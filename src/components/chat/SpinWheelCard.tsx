import { useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, RotateCw, Sparkles, Trophy } from 'lucide-react';
import { formatBotMessageToken, type BotMessagePayload } from '../../utils/botEngine';
import { playUiTone } from '../../utils/soundEffects';

interface SpinWheelCardProps {
  payload: BotMessagePayload;
  canSpinAgain?: boolean;
  onSpinAgain?: (nextContent: string) => Promise<void> | void;
}

const SLICE_PALETTE = [
  { fill: '#9D4EDD', text: '#FFFFFF' }, // Electric Violet
  { fill: '#1A162B', text: '#E0AAFF' }, // Obsidian
  { fill: '#06B6D4', text: '#0B131E' }, // Cyber Cyan
  { fill: '#F59E0B', text: '#1A1205' }, // Gold
];

function getSliceColors(index: number, total: number): { fill: string; text: string } {
  const base = SLICE_PALETTE[index % SLICE_PALETTE.length];
  // Prevent first and last slice from sharing the exact same color when total === 4k + 1
  if (index === total - 1 && total > 1 && total % SLICE_PALETTE.length === 1) {
    return SLICE_PALETTE[1];
  }
  return base;
}

function polarToCartesian(cx: number, cy: number, r: number, angleDegFromTop: number) {
  const rad = ((angleDegFromTop - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function buildWedgePath(
  cx: number,
  cy: number,
  r: number,
  startDeg: number,
  endDeg: number
): string {
  const start = polarToCartesian(cx, cy, r, endDeg);
  const end = polarToCartesian(cx, cy, r, startDeg);
  const largeArc = endDeg - startDeg <= 180 ? '0' : '1';
  return [
    'M',
    cx,
    cy,
    'L',
    start.x.toFixed(2),
    start.y.toFixed(2),
    'A',
    r,
    r,
    0,
    largeArc,
    0,
    end.x.toFixed(2),
    end.y.toFixed(2),
    'Z',
  ].join(' ');
}

function truncateSliceLabel(text: string, count: number): string {
  const maxLen = count >= 10 ? 9 : count >= 7 ? 11 : 14;
  return text.length > maxLen ? `${text.slice(0, maxLen - 1)}…` : text;
}

export function SpinWheelCard({
  payload,
  canSpinAgain = false,
  onSpinAgain,
}: SpinWheelCardProps) {
  const options = useMemo(
    () => (payload.wheelOptions ?? []).filter(Boolean).slice(0, 12),
    [payload.wheelOptions]
  );

  const count = Math.max(2, options.length);
  const winnerIdx = Math.max(
    0,
    Math.min(count - 1, payload.wheelWinnerIndex ?? 0)
  );
  const spinSeed = payload.wheelSpinSeed ?? 1;

  const targetLandingMod = useMemo(() => {
    const sliceDeg = 360 / count;
    const centerDeg = (winnerIdx + 0.5) * sliceDeg;
    const seedFraction = ((spinSeed % 997) / 997) - 0.5;
    const safeOffset = seedFraction * sliceDeg * 0.45;
    return (360 - ((centerDeg + safeOffset) % 360) + 360) % 360;
  }, [count, winnerIdx, spinSeed]);

  const cumulativeBaseRef = useRef(0);
  const [rotationDeg, setRotationDeg] = useState(0);
  const [isSpinning, setIsSpinning] = useState(true);
  const [landed, setLanded] = useState(false);
  const [reSpinningDb, setReSpinningDb] = useState(false);

  useEffect(() => {
    setLanded(false);
    setIsSpinning(true);

    const base = cumulativeBaseRef.current;
    const currentMod = ((base % 360) + 360) % 360;
    const delta = (targetLandingMod - currentMod + 360) % 360;
    const extraTurns = 6 * 360;
    const nextAngle = base + extraTurns + delta;
    cumulativeBaseRef.current = nextAngle;

    let raf1 = 0;
    let raf2 = 0;
    raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        setRotationDeg(nextAngle);
      });
    });

    const landTimer = window.setTimeout(() => {
      setIsSpinning(false);
      setLanded(true);
      playUiTone('mention');
    }, 3550);

    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
      window.clearTimeout(landTimer);
    };
  }, [spinSeed, targetLandingMod]);

  const handleSpinAgain = async () => {
    if (!onSpinAgain || options.length < 2 || reSpinningDb || isSpinning) return;
    setReSpinningDb(true);
    try {
      const nextWinnerIndex = Math.floor(Math.random() * options.length);
      const nextSpinSeed = Date.now() + Math.floor(Math.random() * 10000);
      const updatedToken = formatBotMessageToken({
        ...payload,
        wheelWinnerIndex: nextWinnerIndex,
        wheelSpinSeed: nextSpinSeed,
      });
      await onSpinAgain(updatedToken);
    } finally {
      setReSpinningDb(false);
    }
  };

  if (options.length < 2) {
    return null;
  }

  const sliceDeg = 360 / options.length;
  const winnerLabel = options[winnerIdx] ?? options[0];

  return (
    <div className="mt-3 flex w-full max-w-full flex-col items-center rounded-2xl border border-[#9D4EDD]/40 bg-[#121218] p-3.5 sm:p-4">
      {/* Wheel Stage */}
      <div className="relative mx-auto flex w-full max-w-[280px] aspect-square items-center justify-center">
        {/* Top Pointer Triangle */}
        <div
          className="pointer-events-none absolute -top-2.5 left-1/2 z-20 -translate-x-1/2 drop-shadow-[0_3px_8px_rgba(157,78,221,0.9)]"
          aria-hidden="true"
        >
          <svg width="26" height="24" viewBox="0 0 26 24">
            <polygon
              points="13,22 2,2 24,2"
              fill="#F59E0B"
              stroke="#121218"
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
          </svg>
        </div>

        {/* Outer Glow Ring */}
        <div
          className="h-full w-full rounded-full p-1.5 shadow-[0_0_26px_rgba(157,78,221,0.3)] ring-2 ring-[#9D4EDD]/60"
          style={{ background: 'radial-gradient(circle, #1E1B2E 0%, #121218 100%)' }}
        >
          <svg
            viewBox="0 0 300 300"
            className="h-full w-full select-none rounded-full"
            style={{
              transform: `rotate(${rotationDeg}deg)`,
              transition: 'transform 3500ms cubic-bezier(0.12, 0.85, 0.16, 1)',
            }}
          >
            {options.map((opt, idx) => {
              const startAngle = idx * sliceDeg;
              const endAngle = (idx + 1) * sliceDeg;
              const midAngle = startAngle + sliceDeg / 2;
              const colors = getSliceColors(idx, options.length);
              const isWinnerSlice = landed && idx === winnerIdx;

              return (
                <g key={`${opt}-${idx}`}>
                  <path
                    d={buildWedgePath(150, 150, 144, startAngle, endAngle)}
                    fill={colors.fill}
                    stroke="#121218"
                    strokeWidth={isWinnerSlice ? 3 : 2}
                  />
                  <g
                    transform={`translate(150,150) rotate(${midAngle - 90})`}
                  >
                    <text
                      x={88}
                      y={0}
                      fill={colors.text}
                      fontSize={options.length >= 9 ? '10.5' : options.length >= 6 ? '12' : '13'}
                      fontWeight="800"
                      textAnchor="middle"
                      dominantBaseline="central"
                      style={{ fontFamily: 'system-ui, -apple-system, sans-serif' }}
                    >
                      {truncateSliceLabel(opt, options.length)}
                    </text>
                  </g>
                </g>
              );
            })}

            {/* Center Hub */}
            <circle
              cx="150"
              cy="150"
              r="22"
              fill="#1E1B2E"
              stroke="#9D4EDD"
              strokeWidth="4"
            />
            <circle cx="150" cy="150" r="7" fill="#F59E0B" />
          </svg>
        </div>
      </div>

      {/* Status / Winner Banner */}
      <div className="mt-3.5 w-full">
        {landed ? (
          <div className="relative overflow-hidden rounded-xl border border-amber-400/60 bg-gradient-to-r from-[#9D4EDD]/30 via-[#1E1B2E] to-amber-500/20 px-3.5 py-2.5 text-center shadow-[0_0_22px_rgba(245,158,11,0.28)]">
            <div className="flex items-center justify-center gap-2 text-xs font-extrabold uppercase tracking-wider text-amber-300">
              <Sparkles className="h-3.5 w-3.5 animate-pulse text-amber-300" />
              <span>Wheel Landed</span>
              <Sparkles className="h-3.5 w-3.5 animate-pulse text-[#c77dff]" />
            </div>
            <p className="mt-0.5 flex items-center justify-center gap-1.5 text-sm font-extrabold text-white break-words sm:text-base">
              <Trophy className="h-4 w-4 shrink-0 text-amber-400" />
              <span>Winner: {winnerLabel} 🎉</span>
            </p>
          </div>
        ) : (
          <div className="flex items-center justify-center gap-2 rounded-xl border border-[#9D4EDD]/30 bg-[#1E1B2E] px-3 py-2 text-xs font-semibold text-[#e0aaff]">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#9D4EDD]" />
            <span>Spinning {options.length} choices...</span>
          </div>
        )}
      </div>

      {/* Spin Again Action */}
      {canSpinAgain && onSpinAgain && (
        <button
          type="button"
          disabled={isSpinning || reSpinningDb}
          onClick={() => void handleSpinAgain()}
          className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#9D4EDD]/55 bg-[#9D4EDD]/20 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-[#9D4EDD] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {reSpinningDb ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <RotateCw className="h-3.5 w-3.5 text-[#e0aaff]" />
          )}
          <span>Spin Again</span>
        </button>
      )}
    </div>
  );
}
