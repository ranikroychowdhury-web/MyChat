import { useState } from 'react';
import {
  Bot,
  Check,
  Coins,
  Copy,
  Dices,
  Gamepad2,
  HelpCircle,
  ShieldCheck,
  Sparkles,
  Swords,
  Terminal,
  Trophy,
  Users,
} from 'lucide-react';
import { getServerBotById } from '../../data/serverBots';
import {
  SLASH_COMMAND_CATALOG,
  type BotMessagePayload,
} from '../../utils/botEngine';
import { SpinWheelCard } from './SpinWheelCard';

interface BotEmbedCardProps {
  payload: BotMessagePayload;
  canSpinAgain?: boolean;
  onSpinAgain?: (nextContent: string) => Promise<void> | void;
}

export function BotEmbedCard({
  payload,
  canSpinAgain = false,
  onSpinAgain,
}: BotEmbedCardProps) {
  const [copiedCode, setCopiedCode] = useState(false);
  const bot = getServerBotById(payload.botId);

  const handleCopyCode = async () => {
    if (!payload.roomCode) return;
    try {
      await navigator.clipboard.writeText(payload.roomCode);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Fallback copy if clipboard API is restricted
      const input = document.createElement('input');
      input.value = payload.roomCode;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    }
  };

  return (
    <div className="mt-1.5 w-full min-w-0 max-w-lg overflow-hidden rounded-2xl border border-[#9D4EDD]/45 border-l-4 border-l-[#9D4EDD] bg-gradient-to-br from-[#1E1B2E] via-[#171424] to-[#121218] p-3.5 shadow-[0_0_24px_rgba(157,78,221,0.16)]">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#9D4EDD]/25 text-[#e0aaff]">
            {payload.kind === 'room' ? (
              <Gamepad2 className="h-3.5 w-3.5" />
            ) : payload.kind === 'teams' ? (
              <Swords className="h-3.5 w-3.5" />
            ) : payload.kind === 'roll' ? (
              <Dices className="h-3.5 w-3.5" />
            ) : payload.kind === 'coin' ? (
              <Coins className="h-3.5 w-3.5" />
            ) : payload.kind === 'wheel' ? (
              <Sparkles className="h-3.5 w-3.5 text-amber-400" />
            ) : payload.kind === 'welcome' ? (
              <ShieldCheck className="h-3.5 w-3.5" />
            ) : payload.kind === 'tip' ? (
              <HelpCircle className="h-3.5 w-3.5" />
            ) : payload.kind === 'scrims' ? (
              <Trophy className="h-3.5 w-3.5 text-amber-400" />
            ) : payload.kind === 'announcement' ? (
              <Sparkles className="h-3.5 w-3.5 text-[#c77dff]" />
            ) : (
              <Bot className="h-3.5 w-3.5" />
            )}
          </div>
          <span className="truncate text-xs font-bold uppercase tracking-wider text-[#c77dff]">
            {bot.displayName} • {bot.badgeText}
          </span>
        </div>

        {payload.triggeredBy && (
          <span className="shrink-0 text-[10px] text-zinc-400">
            by {payload.triggeredBy}
          </span>
        )}
      </div>

      <h4 className="mt-2 text-sm font-bold text-white break-words">{payload.title}</h4>

      {payload.body && (
        <p className="mt-1 text-xs leading-relaxed text-zinc-300 break-words">
          {payload.body}
        </p>
      )}

      {/* /room Card */}
      {payload.kind === 'room' && payload.roomCode && (
        <div className="mt-3 rounded-xl border border-[#9D4EDD]/40 bg-[#121218] p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                {payload.game || 'Custom Match'} Room Code
              </p>
              <p className="mt-0.5 font-mono text-lg font-extrabold tracking-widest text-[#e0aaff] break-all">
                {payload.roomCode}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleCopyCode()}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#9D4EDD] px-3 py-2 text-xs font-bold text-white shadow-[0_0_16px_rgba(157,78,221,0.45)] transition hover:brightness-110 active:scale-95"
            >
              {copiedCode ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  Copied!
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  1-Tap Copy
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* /team Shuffle Card */}
      {payload.kind === 'teams' && (
        <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <div className="rounded-xl border border-[#9D4EDD]/35 bg-[#121218] p-2.5">
            <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#c77dff]">
              <Users className="h-3 w-3" />
              Team Alpha ({payload.teamAlpha?.length ?? 0})
            </p>
            <div className="flex flex-wrap gap-1.5">
              {(payload.teamAlpha ?? []).map((name, idx) => (
                <span
                  key={`${name}-${idx}`}
                  className="rounded-lg border border-[#9D4EDD]/30 bg-[#1E1B2E] px-2 py-0.5 text-xs font-medium text-white"
                >
                  {name}
                </span>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-fuchsia-500/35 bg-[#121218] p-2.5">
            <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-fuchsia-300">
              <Users className="h-3 w-3" />
              Team Bravo ({payload.teamBravo?.length ?? 0})
            </p>
            <div className="flex flex-wrap gap-1.5">
              {(payload.teamBravo ?? []).map((name, idx) => (
                <span
                  key={`${name}-${idx}`}
                  className="rounded-lg border border-fuchsia-500/30 bg-[#1E1B2E] px-2 py-0.5 text-xs font-medium text-white"
                >
                  {name}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* /roll Card */}
      {payload.kind === 'roll' && typeof payload.rollValue === 'number' && (
        <div className="mt-3 flex items-center justify-between rounded-xl border border-[#9D4EDD]/35 bg-[#121218] px-3.5 py-2.5">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
              Range: 1 – {payload.rollMax ?? 100}
            </p>
            <p className="text-xs text-zinc-300">Random Roll Result</p>
          </div>
          <span className="rounded-xl border border-[#9D4EDD]/60 bg-[#9D4EDD]/25 px-3.5 py-1 font-mono text-xl font-extrabold text-white shadow-[0_0_14px_rgba(157,78,221,0.4)]">
            {payload.rollValue}
          </span>
        </div>
      )}

      {/* /coin Card */}
      {payload.kind === 'coin' && payload.coinResult && (
        <div className="mt-3 flex items-center justify-between rounded-xl border border-[#9D4EDD]/35 bg-[#121218] px-3.5 py-2.5">
          <div className="flex items-center gap-2 text-xs text-zinc-300">
            <Sparkles className="h-4 w-4 text-[#c77dff]" />
            <span>Tie-Breaker Coin Flip</span>
          </div>
          <span className="rounded-xl border border-[#9D4EDD]/60 bg-[#9D4EDD]/25 px-3 py-1 text-sm font-bold text-[#e0aaff]">
            {payload.coinResult === 'Heads' ? '🪙 Heads' : '🪙 Tails'}
          </span>
        </div>
      )}

      {/* /wheel Interactive Spin the Wheel Card */}
      {payload.kind === 'wheel' && (
        <SpinWheelCard
          payload={payload}
          canSpinAgain={canSpinAgain}
          onSpinAgain={onSpinAgain}
        />
      )}

      {/* /bothelp List */}
      {payload.kind === 'help' && (
        <div className="mt-3 space-y-1.5 rounded-xl border border-[#9D4EDD]/30 bg-[#121218] p-2.5">
          {SLASH_COMMAND_CATALOG.map((item) => (
            <div
              key={item.command}
              className="flex flex-col gap-0.5 rounded-lg px-2 py-1.5 text-xs transition hover:bg-[#1E1B2E]/80 sm:flex-row sm:items-center sm:justify-between sm:gap-2"
            >
              <div className="min-w-0">
                <code className="font-mono font-bold text-[#e0aaff]">{item.usage}</code>
                <p className="text-[11px] text-zinc-400">{item.description}</p>
              </div>
              <span className="shrink-0 self-start rounded-md border border-[#9D4EDD]/40 bg-[#9D4EDD]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#c77dff] sm:self-center">
                {item.botName}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* /welcome Rules Box */}
      {payload.kind === 'welcome' && (
        <div className="mt-3 space-y-1.5 rounded-xl border border-[#9D4EDD]/30 bg-[#121218] p-3 text-xs text-zinc-300">
          <p className="font-semibold text-[#e0aaff]">Quick Server Rules & Shortcuts:</p>
          <ul className="space-y-1 text-[11px] text-zinc-300">
            <li>• Keep chat chill, respectful, and spoiler-free.</li>
            <li>
              • Drop custom lobby IDs with{' '}
              <code className="rounded bg-[#1E1B2E] px-1 py-0.5 font-mono text-[#e0aaff]">
                /room [game] [code]
              </code>
            </li>
            <li>
              • Run{' '}
              <code className="rounded bg-[#1E1B2E] px-1 py-0.5 font-mono text-[#e0aaff]">
                /bothelp
              </code>{' '}
              anytime to view all squad & utility commands.
            </li>
          </ul>
        </div>
      )}

      {/* Usage Tip Code Box */}
      {payload.kind === 'tip' && payload.usageExample && (
        <div className="mt-2.5 flex items-center gap-2 rounded-xl border border-[#9D4EDD]/35 bg-[#121218] px-3 py-2 text-xs">
          <Terminal className="h-3.5 w-3.5 shrink-0 text-[#c77dff]" />
          <span className="text-zinc-400">Example:</span>
          <code className="truncate font-mono font-semibold text-[#e0aaff]">
            {payload.usageExample}
          </code>
        </div>
      )}

      {/* Meta Grid (Match Announcement / Auto-Reply Details) */}
      {payload.metaPairs && payload.metaPairs.length > 0 && (
        <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl border border-[#9D4EDD]/30 bg-[#121218] p-2.5 text-xs">
          {payload.metaPairs.map((pair, idx) => (
            <div key={`${pair.label}-${idx}`} className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                {pair.label}
              </p>
              <p className="truncate font-semibold text-[#e0aaff]">{pair.value}</p>
            </div>
          ))}
        </div>
      )}

      {/* Scrims Tournament Standings List */}
      {payload.standingsLines && payload.standingsLines.length > 0 && (
        <div className="mt-3 space-y-1 rounded-xl border border-amber-500/30 bg-[#121218] p-3 text-xs">
          {payload.standingsLines.map((line, idx) => (
            <p key={idx} className="leading-relaxed text-zinc-200 break-words">
              {line}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
