import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Coins,
  Dices,
  Gamepad2,
  RotateCcw,
  Shuffle,
  Sparkles,
  Users,
  Zap,
} from 'lucide-react';
import type { UserProfile } from '../../types';
import { HubHeader } from './HubHeader';
import { cn } from '../../lib/cn';

interface ArcadeViewProps {
  serverId?: string;
  members: UserProfile[];
  currentUserName: string;
  onBack: () => void;
  onOpenMobileMenu: () => void;
  hasUnreadIndicator?: boolean;
}

interface TriviaQuestion {
  id: string;
  game: string;
  question: string;
  options: string[];
  answerIdx: number;
}

const TRIVIA_BANK: TriviaQuestion[] = [
  {
    id: 'tr-1',
    game: 'Free Fire',
    question: 'Which Free Fire character is famous for the "Drop the Beat" healing aura skill?',
    options: ['DJ Alok', 'Chrono', 'Kelly', 'Hayato'],
    answerIdx: 0,
  },
  {
    id: 'tr-2',
    game: 'Free Fire',
    question: 'What is the maximum squad size in standard Free Fire Battle Royale & Clash Squad?',
    options: ['3 Players', '4 Players', '5 Players', '6 Players'],
    answerIdx: 1,
  },
  {
    id: 'tr-3',
    game: 'BGMI / PUBG',
    question: 'Which iconic phrase appears when your squad wins a Battle Royale match in BGMI?',
    options: ['Booyah!', 'Ace Victory!', 'Winner Winner Chicken Dinner!', 'Flawless Clear!'],
    answerIdx: 2,
  },
  {
    id: 'tr-4',
    game: 'Valorant',
    question: 'How many rounds must a team win first to take a standard unrated/competitive Valorant map (without overtime)?',
    options: ['11 Rounds', '13 Rounds', '15 Rounds', '16 Rounds'],
    answerIdx: 1,
  },
  {
    id: 'tr-5',
    game: 'Free Fire',
    question: 'Which map is Free Fire’s original classic Battle Royale island featuring Clock Tower & Peak?',
    options: ['Purgatory', 'Kalahari', 'Bermuda', 'Alpine'],
    answerIdx: 2,
  },
  {
    id: 'tr-6',
    game: 'Esports Tech',
    question: 'What does "Ping" measure in online multiplayer shooters?',
    options: [
      'Frame rate per second',
      'Network round-trip latency in milliseconds',
      'GPU memory temperature',
      'Microphone sample rate',
    ],
    answerIdx: 1,
  },
  {
    id: 'tr-7',
    game: 'Valorant',
    question: 'Which Valorant Agent deploys the "From the Shadows" teleport ultimate?',
    options: ['Omen', 'Jett', 'Sova', 'Sage'],
    answerIdx: 0,
  },
  {
    id: 'tr-8',
    game: 'Gaming',
    question: 'Which refresh rate is generally preferred for ultra-smooth competitive FPS gameplay?',
    options: ['30 Hz', '60 Hz', '144 Hz+', '24 Hz'],
    answerIdx: 2,
  },
];

interface ReactionScoreEntry {
  player: string;
  ms: number;
  recordedAt: string;
}

export function ArcadeView({
  serverId = 'global',
  members,
  currentUserName,
  onBack,
  onOpenMobileMenu,
  hasUnreadIndicator = false,
}: ArcadeViewProps) {
  const [activeGame, setActiveGame] = useState<'trivia' | 'reaction' | 'randomizer'>('trivia');

  // Trivia state
  const [triviaIdx, setTriviaIdx] = useState(0);
  const [selectedChoice, setSelectedChoice] = useState<number | null>(null);
  const [triviaScore, setTriviaScore] = useState(0);
  const [triviaStreak, setTriviaStreak] = useState(0);

  // Reaction Speed Duel state
  const [reactionPhase, setReactionPhase] = useState<'idle' | 'waiting' | 'ready' | 'early' | 'done'>('idle');
  const [reactionMs, setReactionMs] = useState<number | null>(null);
  const reactionGoTsRef = useRef<number>(0);
  const reactionTimerRef = useRef<number | null>(null);
  const leaderboardKey = `mychat_arcade_reaction_${serverId}`;
  const [leaderboard, setLeaderboard] = useState<ReactionScoreEntry[]>(() => {
    try {
      const raw = localStorage.getItem(leaderboardKey);
      return raw ? (JSON.parse(raw) as ReactionScoreEntry[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      const raw = localStorage.getItem(leaderboardKey);
      setLeaderboard(raw ? (JSON.parse(raw) as ReactionScoreEntry[]) : []);
    } catch {
      setLeaderboard([]);
    }
  }, [leaderboardKey]);

  useEffect(() => {
    return () => {
      if (reactionTimerRef.current !== null) {
        window.clearTimeout(reactionTimerRef.current);
      }
    };
  }, []);

  // Randomizer state
  const [coinResult, setCoinResult] = useState<'Heads' | 'Tails' | null>(null);
  const [diceMax, setDiceMax] = useState(100);
  const [diceRoll, setDiceRoll] = useState<number | null>(null);
  const [playerListInput, setPlayerListInput] = useState(() => {
    const names = members
      .filter((m) => !m.id.startsWith('bot:') && m.status !== 'offline')
      .map((m) => m.displayName);
    return names.length >= 2 ? names.join(', ') : 'Alex, Sam, Rohan, Leo';
  });
  const [splitTeams, setSplitTeams] = useState<{ alpha: string[]; bravo: string[] } | null>(null);

  const currentQuestion = TRIVIA_BANK[triviaIdx % TRIVIA_BANK.length];

  const handleSelectTrivia = (idx: number) => {
    if (selectedChoice !== null) return;
    setSelectedChoice(idx);
    if (idx === currentQuestion.answerIdx) {
      setTriviaScore((s) => s + 10);
      setTriviaStreak((st) => st + 1);
    } else {
      setTriviaStreak(0);
    }
  };

  const handleNextTrivia = () => {
    setSelectedChoice(null);
    setTriviaIdx((i) => (i + 1) % TRIVIA_BANK.length);
  };

  const startReactionDuel = () => {
    if (reactionTimerRef.current !== null) {
      window.clearTimeout(reactionTimerRef.current);
    }
    setReactionMs(null);
    setReactionPhase('waiting');
    const delay = 1400 + Math.floor(Math.random() * 2100);
    reactionTimerRef.current = window.setTimeout(() => {
      reactionGoTsRef.current = performance.now();
      setReactionPhase('ready');
      reactionTimerRef.current = null;
    }, delay);
  };

  const handleReactionTap = () => {
    if (reactionPhase === 'idle' || reactionPhase === 'done' || reactionPhase === 'early') {
      startReactionDuel();
      return;
    }
    if (reactionPhase === 'waiting') {
      if (reactionTimerRef.current !== null) {
        window.clearTimeout(reactionTimerRef.current);
        reactionTimerRef.current = null;
      }
      setReactionPhase('early');
      return;
    }
    if (reactionPhase === 'ready') {
      const ms = Math.max(1, Math.round(performance.now() - reactionGoTsRef.current));
      setReactionMs(ms);
      setReactionPhase('done');
      const nextBoard = [
        ...leaderboard,
        {
          player: currentUserName,
          ms,
          recordedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]
        .sort((a, b) => a.ms - b.ms)
        .slice(0, 6);
      setLeaderboard(nextBoard);
      try {
        localStorage.setItem(leaderboardKey, JSON.stringify(nextBoard));
      } catch {
        // Ignore storage quota errors
      }
    }
  };

  const handleShuffleSplit = () => {
    const tokens = playerListInput
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const list = tokens.length >= 2 ? [...tokens] : ['Player 1', 'Player 2', 'Player 3', 'Player 4'];
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    const mid = Math.ceil(list.length / 2);
    setSplitTeams({
      alpha: list.slice(0, mid),
      bravo: list.slice(mid),
    });
  };

  const bestReaction = useMemo(
    () => (leaderboard.length > 0 ? leaderboard[0].ms : null),
    [leaderboard]
  );

  return (
    <div className="flex min-h-0 w-full max-w-full min-w-0 flex-1 flex-col overflow-hidden bg-[#121218]">
      <HubHeader
        title="Squad Arcade"
        subtitle="Gaming Trivia, Reaction Speed Duel & Quick Squad Randomizer"
        icon={<Gamepad2 className="h-4 w-4 text-[#06B6D4]" />}
        iconWrapperClass="bg-[#06B6D4]/20 text-[#06B6D4]"
        onBack={onBack}
        onOpenMobileMenu={onOpenMobileMenu}
        hasUnreadIndicator={hasUnreadIndicator}
        rightSlot={
          <span className="rounded-full border border-[#06B6D4]/40 bg-[#1E1B2E] px-2.5 py-1 text-[11px] font-bold text-[#06B6D4]">
            Score: {triviaScore}
          </span>
        }
      />

      <div className="w-full max-w-full min-w-0 flex-1 space-y-5 overflow-y-auto overflow-x-hidden p-3.5 sm:p-6">
        {/* Mini-Game Selector Tabs */}
        <div className="flex flex-wrap gap-2">
          {(
            [
              ['trivia', 'Gaming Trivia', Sparkles],
              ['reaction', 'Reaction Speed Duel', Zap],
              ['randomizer', 'Squad Randomizer', Dices],
            ] as const
          ).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              onClick={() => setActiveGame(key)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition',
                activeGame === key
                  ? 'border-[#06B6D4] bg-[#06B6D4] text-black shadow-[0_0_16px_rgba(6,182,212,0.4)]'
                  : 'border-violet-500/25 bg-[#1E1B2E] text-zinc-200 hover:border-[#06B6D4]/60'
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>

        {/* 1. Gaming Trivia */}
        {activeGame === 'trivia' && (
          <section className="mx-auto max-w-2xl rounded-2xl border border-[#06B6D4]/30 bg-[#1E1B2E] p-5 shadow-xl">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <span className="rounded-full border border-[#06B6D4]/40 bg-[#121218] px-2.5 py-0.5 text-[10px] font-bold uppercase text-[#06B6D4]">
                {currentQuestion.game} • Q{triviaIdx + 1}/{TRIVIA_BANK.length}
              </span>
              <span className="text-xs font-semibold text-[#c77dff]">
                Streak: {triviaStreak} 🔥 • Total Score: {triviaScore}
              </span>
            </div>

            <h2 className="text-base font-bold text-white sm:text-lg">
              {currentQuestion.question}
            </h2>

            <div className="mt-4 space-y-2">
              {currentQuestion.options.map((opt, idx) => {
                const answered = selectedChoice !== null;
                const isCorrect = idx === currentQuestion.answerIdx;
                const isPicked = idx === selectedChoice;
                return (
                  <button
                    key={opt}
                    type="button"
                    disabled={answered}
                    onClick={() => handleSelectTrivia(idx)}
                    className={cn(
                      'flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-xs font-semibold transition sm:text-sm',
                      answered && isCorrect
                        ? 'border-emerald-500 bg-emerald-500/20 text-emerald-200'
                        : answered && isPicked
                          ? 'border-rose-500 bg-rose-500/20 text-rose-200'
                          : 'border-violet-500/25 bg-[#121218] text-zinc-100 hover:border-[#06B6D4]'
                    )}
                  >
                    <span>{opt}</span>
                  </button>
                );
              })}
            </div>

            <div className="mt-4 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setTriviaScore(0);
                  setTriviaStreak(0);
                  setTriviaIdx(0);
                  setSelectedChoice(null);
                }}
                className="inline-flex items-center gap-1 rounded-xl border border-zinc-700 bg-[#121218] px-3 py-1.5 text-xs font-semibold text-zinc-300 hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Restart
              </button>

              <button
                type="button"
                onClick={handleNextTrivia}
                className="rounded-xl bg-[#9D4EDD] px-4 py-1.5 text-xs font-bold text-white shadow-[0_0_14px_rgba(157,78,221,0.45)] hover:brightness-110"
              >
                Next Question
              </button>
            </div>
          </section>
        )}

        {/* 2. Reaction Speed Duel */}
        {activeGame === 'reaction' && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <section className="lg:col-span-2">
              <button
                type="button"
                onClick={handleReactionTap}
                style={{ touchAction: 'manipulation' }}
                className={cn(
                  'flex h-64 w-full flex-col items-center justify-center rounded-2xl border-2 p-6 text-center transition select-none',
                  reactionPhase === 'ready'
                    ? 'border-[#c77dff] bg-[#9D4EDD] text-white shadow-[0_0_40px_rgba(157,78,221,0.7)]'
                    : reactionPhase === 'waiting'
                      ? 'border-amber-500/50 bg-[#251b1a] text-amber-200'
                      : reactionPhase === 'early'
                        ? 'border-rose-500 bg-rose-950/50 text-rose-200'
                        : 'border-[#06B6D4]/40 bg-[#1E1B2E] text-white hover:border-[#06B6D4]'
                )}
              >
                <Zap className="mb-3 h-10 w-10" />
                <p className="text-lg font-extrabold sm:text-2xl">
                  {reactionPhase === 'idle' && 'Tap Anywhere to Start Duel'}
                  {reactionPhase === 'waiting' && 'Wait for #9D4EDD Violet Flash...'}
                  {reactionPhase === 'ready' && 'TAP NOW!!'}
                  {reactionPhase === 'early' && 'Too Early! Tap to Retry'}
                  {reactionPhase === 'done' && `${reactionMs} ms!`}
                </p>
                <p className="mt-1.5 text-xs opacity-85">
                  {reactionPhase === 'done'
                    ? 'Tap again to challenge your personal best'
                    : reactionPhase === 'idle'
                      ? 'Test your reflex speed when the screen flashes violet'
                      : ''}
                </p>
              </button>
            </section>

            <section className="rounded-2xl border border-[#9D4EDD]/30 bg-[#1E1B2E] p-4 shadow-lg">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#c77dff]">
                  <Award className="h-4 w-4 text-amber-400" />
                  Server Top Times
                </h3>
                {bestReaction !== null && (
                  <span className="font-mono text-xs font-bold text-[#06B6D4]">
                    Best: {bestReaction} ms
                  </span>
                )}
              </div>
              {leaderboard.length === 0 ? (
                <p className="text-xs text-zinc-400">
                  Play a round to record your squad reaction leaderboard!
                </p>
              ) : (
                <div className="space-y-1.5">
                  {leaderboard.map((row, idx) => (
                    <div
                      key={`${row.player}-${row.ms}-${idx}`}
                      className="flex items-center justify-between rounded-xl border border-violet-500/20 bg-[#121218] px-3 py-2 text-xs"
                    >
                      <span className="truncate font-semibold text-white">
                        #{idx + 1} {row.player}
                      </span>
                      <span className="shrink-0 font-mono font-bold text-[#06B6D4]">
                        {row.ms} ms
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* 3. Quick Squad Randomizer */}
        {activeGame === 'randomizer' && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* Coin & Dice */}
            <section className="space-y-4 rounded-2xl border border-[#06B6D4]/30 bg-[#1E1B2E] p-4">
              <h3 className="text-sm font-bold text-white">Coin Flip &amp; Custom Dice</h3>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-violet-500/20 bg-[#121218] p-3">
                <div>
                  <p className="text-xs font-semibold text-zinc-300">Tie-Breaker Coin</p>
                  <p className="text-lg font-extrabold text-[#e0aaff]">
                    {coinResult ? `🪙 ${coinResult}` : 'Tap Flip'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCoinResult(Math.random() < 0.5 ? 'Heads' : 'Tails')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#9D4EDD] px-3.5 py-2 text-xs font-bold text-white hover:brightness-110"
                >
                  <Coins className="h-3.5 w-3.5" />
                  Flip Coin
                </button>
              </div>

              <div className="space-y-2.5 rounded-xl border border-violet-500/20 bg-[#121218] p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-zinc-300">Roll 1 – {diceMax}</p>
                  <div className="flex gap-1">
                    {[6, 20, 100].map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setDiceMax(d)}
                        className={cn(
                          'rounded-lg px-2 py-0.5 text-[11px] font-bold',
                          diceMax === d
                            ? 'bg-[#06B6D4] text-black'
                            : 'bg-[#1E1B2E] text-zinc-300'
                        )}
                      >
                        d{d}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex items-center justify-between">
                  <span className="font-mono text-2xl font-extrabold text-[#06B6D4]">
                    {diceRoll ?? '—'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setDiceRoll(Math.floor(Math.random() * diceMax) + 1)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#06B6D4] px-3.5 py-2 text-xs font-bold text-black hover:brightness-110"
                  >
                    <Dices className="h-3.5 w-3.5" />
                    Roll Dice
                  </button>
                </div>
              </div>
            </section>

            {/* Quick Team Splitter */}
            <section className="space-y-3 rounded-2xl border border-[#9D4EDD]/30 bg-[#1E1B2E] p-4">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-1.5 text-sm font-bold text-white">
                  <Users className="h-4 w-4 text-[#c77dff]" />
                  Squad Team Splitter
                </h3>
                <button
                  type="button"
                  onClick={handleShuffleSplit}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#9D4EDD] px-3 py-1.5 text-xs font-bold text-white hover:brightness-110"
                >
                  <Shuffle className="h-3.5 w-3.5" />
                  Split Teams
                </button>
              </div>

              <textarea
                rows={2}
                value={playerListInput}
                onChange={(e) => setPlayerListInput(e.target.value)}
                placeholder="Comma-separated player names..."
                className="w-full rounded-xl border border-violet-500/25 bg-[#121218] px-3 py-2 text-xs text-white focus:border-[#9D4EDD] focus:outline-none"
              />

              {splitTeams && (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div className="rounded-xl border border-[#9D4EDD]/35 bg-[#121218] p-2.5">
                    <p className="mb-1 text-[11px] font-bold uppercase text-[#c77dff]">
                      Team Alpha
                    </p>
                    <p className="text-xs text-zinc-200">{splitTeams.alpha.join(', ')}</p>
                  </div>
                  <div className="rounded-xl border border-[#06B6D4]/35 bg-[#121218] p-2.5">
                    <p className="mb-1 text-[11px] font-bold uppercase text-[#06B6D4]">
                      Team Bravo
                    </p>
                    <p className="text-xs text-zinc-200">{splitTeams.bravo.join(', ')}</p>
                  </div>
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
