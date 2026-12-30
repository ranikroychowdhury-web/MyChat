import { useMemo, useState } from 'react';
import {
  Check,
  Crown,
  Loader2,
  RotateCcw,
  Send,
  Shuffle,
  Trophy,
  Users,
} from 'lucide-react';
import type { Server, UserProfile } from '../../types';
import { formatBotMessageToken } from '../../utils/botEngine';
import { HubHeader } from './HubHeader';
import { cn } from '../../lib/cn';

interface ScrimsViewProps {
  activeServer: Server | null;
  members: UserProfile[];
  currentUserName: string;
  onPostToGeneral: (content: string) => Promise<void>;
  onBack: () => void;
  onOpenMobileMenu: () => void;
  hasUnreadIndicator?: boolean;
}

const DEFAULT_8_TEAMS = [
  'Team Phoenix',
  'Alpha Squad',
  'Night Raiders',
  'Vortex Gaming',
  'Shadow Wolves',
  'Crimson Strikers',
  'Apex Legends',
  'Nova Esports',
];

export function ScrimsView({
  activeServer,
  members,
  currentUserName,
  onPostToGeneral,
  onBack,
  onOpenMobileMenu,
  hasUnreadIndicator = false,
}: ScrimsViewProps) {
  const [bracketSize, setBracketSize] = useState<4 | 8>(4);
  const [tournamentName, setTournamentName] = useState('Weekend Custom Knockout');
  const [teams, setTeams] = useState<string[]>(DEFAULT_8_TEAMS);
  // Winners stored cleanly by round index
  const [qfWinners, setQfWinners] = useState<(number | null)[]>([null, null, null, null]);
  const [sfWinners, setSfWinners] = useState<(string | null)[]>([null, null]);
  const [champion, setChampion] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);

  const activeTeams = useMemo(() => teams.slice(0, bracketSize), [teams, bracketSize]);

  const handleSizeChange = (nextSize: 4 | 8) => {
    setBracketSize(nextSize);
    setQfWinners([null, null, null, null]);
    setSfWinners([null, null]);
    setChampion(null);
  };

  const resetBracket = () => {
    setQfWinners([null, null, null, null]);
    setSfWinners([null, null]);
    setChampion(null);
  };

  const handleFillFromMembers = () => {
    const names = members
      .filter((m) => !m.id.startsWith('bot:'))
      .map((m) => m.displayName)
      .filter(Boolean);
    const next = [...teams];
    for (let i = 0; i < bracketSize; i++) {
      next[i] = names[i] ? `Squad ${names[i]}` : DEFAULT_8_TEAMS[i];
    }
    setTeams(next);
    resetBracket();
  };

  const handleShuffleTeams = () => {
    const subset = [...teams.slice(0, bracketSize)];
    for (let i = subset.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [subset[i], subset[j]] = [subset[j], subset[i]];
    }
    setTeams((prev) => [...subset, ...prev.slice(bracketSize)]);
    resetBracket();
  };

  // Semifinal slots depend on bracket size
  const sfSlotTeams: Array<[string | null, string | null]> =
    bracketSize === 4
      ? [
          [activeTeams[0] || 'Team 1', activeTeams[1] || 'Team 2'],
          [activeTeams[2] || 'Team 3', activeTeams[3] || 'Team 4'],
        ]
      : [
          [
            qfWinners[0] !== null ? activeTeams[qfWinners[0]] : null,
            qfWinners[1] !== null ? activeTeams[qfWinners[1]] : null,
          ],
          [
            qfWinners[2] !== null ? activeTeams[qfWinners[2]] : null,
            qfWinners[3] !== null ? activeTeams[qfWinners[3]] : null,
          ],
        ];

  const finalPair: [string | null, string | null] = [sfWinners[0], sfWinners[1]];

  const pickQfWinner = (matchIdx: number, teamIdx: number) => {
    const nextQf = [...qfWinners];
    nextQf[matchIdx] = teamIdx;
    setQfWinners(nextQf);
    const sfIdx = Math.floor(matchIdx / 2);
    const nextSf = [...sfWinners];
    if (nextSf[sfIdx] !== null) {
      if (champion === nextSf[sfIdx]) setChampion(null);
      nextSf[sfIdx] = null;
      setSfWinners(nextSf);
    }
  };

  const pickSfWinner = (sfIdx: number, name: string | null) => {
    if (!name) return;
    const nextSf = [...sfWinners];
    const prevWinner = nextSf[sfIdx];
    nextSf[sfIdx] = name;
    setSfWinners(nextSf);
    if (prevWinner && champion === prevWinner) {
      setChampion(null);
    }
  };

  const handleShareBracket = async () => {
    setShareFeedback(null);
    setSharing(true);
    try {
      const lines: string[] = [];
      if (bracketSize === 8) {
        lines.push('Quarterfinals:');
        for (let m = 0; m < 4; m++) {
          const a = activeTeams[m * 2] || `Team ${m * 2 + 1}`;
          const b = activeTeams[m * 2 + 1] || `Team ${m * 2 + 2}`;
          const w = qfWinners[m] !== null ? activeTeams[qfWinners[m]!] : 'TBD';
          lines.push(`• QF${m + 1}: ${a} vs ${b} → Winner: ${w}`);
        }
      }
      lines.push('Semifinals:');
      lines.push(
        `• SF1: ${sfSlotTeams[0][0] ?? 'TBD'} vs ${sfSlotTeams[0][1] ?? 'TBD'} → Winner: ${sfWinners[0] ?? 'TBD'}`
      );
      lines.push(
        `• SF2: ${sfSlotTeams[1][0] ?? 'TBD'} vs ${sfSlotTeams[1][1] ?? 'TBD'} → Winner: ${sfWinners[1] ?? 'TBD'}`
      );
      lines.push(
        `Finals: ${finalPair[0] ?? 'TBD'} vs ${finalPair[1] ?? 'TBD'} → 🏆 Champion: ${champion ?? 'In Progress'}`
      );

      const token = formatBotMessageToken({
        botId: 'squad-master',
        kind: 'scrims',
        triggeredBy: currentUserName,
        title: tournamentName.trim() || 'Knockout Tournament Standings',
        body: champion
          ? `🏆 Champion crowned: ${champion}!`
          : `${bracketSize}-Team Knockout Bracket updated live.`,
        standingsLines: lines,
      });

      await onPostToGeneral(token);
      setShareFeedback('Bracket standings posted to #general!');
      window.setTimeout(() => setShareFeedback(null), 2600);
    } catch (err) {
      setShareFeedback(
        err instanceof Error ? err.message : 'Unable to share bracket to #general.'
      );
    } finally {
      setSharing(false);
    }
  };

  return (
    <div className="flex min-h-0 w-full max-w-full min-w-0 flex-1 flex-col overflow-hidden bg-[#121218]">
      <HubHeader
        title="Scrims & Tournaments"
        subtitle={
          activeServer
            ? `${activeServer.name} • Knockout Bracket Generator`
            : '4-Team & 8-Team Knockout Bracket Generator'
        }
        icon={<Trophy className="h-4 w-4 text-[#F59E0B]" />}
        iconWrapperClass="bg-[#F59E0B]/20 text-[#F59E0B]"
        onBack={onBack}
        onOpenMobileMenu={onOpenMobileMenu}
        hasUnreadIndicator={hasUnreadIndicator}
        rightSlot={
          <button
            type="button"
            disabled={sharing}
            onClick={() => void handleShareBracket()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#9D4EDD] px-3 py-1.5 text-xs font-bold text-white shadow-[0_0_14px_rgba(157,78,221,0.45)] transition hover:brightness-110 disabled:opacity-60"
          >
            {sharing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : shareFeedback ? (
              <Check className="h-3.5 w-3.5" />
            ) : (
              <Send className="h-3.5 w-3.5" />
            )}
            <span className="hidden sm:inline">Share Bracket to #general</span>
            <span className="sm:hidden">Share</span>
          </button>
        }
      />

      <div className="w-full max-w-full min-w-0 flex-1 space-y-5 overflow-y-auto overflow-x-hidden p-3.5 sm:p-6">
        {shareFeedback && (
          <div className="rounded-xl border border-[#9D4EDD]/45 bg-[#1E1B2E] px-4 py-2 text-xs font-semibold text-[#e0aaff]">
            {shareFeedback}
          </div>
        )}

        {/* Controls & Team Roster Setup */}
        <section className="rounded-2xl border border-[#F59E0B]/30 bg-[#1E1B2E] p-4 shadow-lg">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="min-w-0 flex-1">
              <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-amber-300/80">
                Tournament Title
              </label>
              <input
                type="text"
                value={tournamentName}
                onChange={(e) => setTournamentName(e.target.value)}
                className="w-full max-w-md rounded-xl border border-violet-500/25 bg-[#121218] px-3 py-2 text-xs font-semibold text-white focus:border-[#F59E0B] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-xl border border-violet-500/25 bg-[#121218] p-0.5">
                {([4, 8] as const).map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => handleSizeChange(sz)}
                    className={cn(
                      'rounded-lg px-3 py-1.5 text-xs font-bold transition',
                      bracketSize === sz
                        ? 'bg-[#F59E0B] text-black'
                        : 'text-zinc-300 hover:text-white'
                    )}
                  >
                    {sz} Teams
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={handleFillFromMembers}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#9D4EDD]/40 bg-[#121218] px-3 py-1.5 text-xs font-semibold text-[#e0aaff] hover:border-[#9D4EDD] hover:text-white"
              >
                <Users className="h-3.5 w-3.5" />
                Fill with Server Members
              </button>

              <button
                type="button"
                onClick={handleShuffleTeams}
                className="inline-flex items-center gap-1.5 rounded-xl border border-violet-500/25 bg-[#121218] px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:border-[#F59E0B] hover:text-white"
              >
                <Shuffle className="h-3.5 w-3.5" />
                Shuffle
              </button>

              <button
                type="button"
                onClick={resetBracket}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-[#121218] px-3 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/15"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>
            </div>
          </div>

          {/* Editable Team Inputs */}
          <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {activeTeams.map((teamName, idx) => (
              <div key={idx} className="flex items-center gap-2 rounded-xl border border-violet-500/20 bg-[#121218] px-2.5 py-1.5">
                <span className="shrink-0 font-mono text-[10px] font-bold text-amber-400">
                  #{idx + 1}
                </span>
                <input
                  type="text"
                  value={teamName}
                  onChange={(e) => {
                    const val = e.target.value;
                    setTeams((prev) => prev.map((t, i) => (i === idx ? val : t)));
                  }}
                  className="w-full min-w-0 bg-transparent text-xs text-white focus:outline-none"
                />
              </div>
            ))}
          </div>
        </section>

        {/* Interactive Knockout Bracket */}
        <section className="rounded-2xl border border-[#9D4EDD]/30 bg-[#1E1B2E] p-4 shadow-lg">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-white">Interactive Bracket</h2>
              <p className="text-[11px] text-zinc-400">
                Tap a winning team in each matchup to advance them to the next round.
              </p>
            </div>
            {champion && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/50 bg-[#F59E0B]/20 px-3 py-1 text-xs font-bold text-amber-200 shadow-[0_0_16px_rgba(245,158,11,0.3)]">
                <Crown className="h-3.5 w-3.5 text-[#F59E0B]" />
                Champion: {champion}
              </span>
            )}
          </div>

          <div
            className={cn(
              'grid grid-cols-1 gap-4',
              bracketSize === 8 ? 'lg:grid-cols-4' : 'lg:grid-cols-3'
            )}
          >
            {/* Quarterfinals (8-team mode) */}
            {bracketSize === 8 && (
              <div className="space-y-3">
                <p className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                  Quarterfinals
                </p>
                {[0, 1, 2, 3].map((matchIdx) => {
                  const idxA = matchIdx * 2;
                  const idxB = matchIdx * 2 + 1;
                  const teamA = activeTeams[idxA] || `Team ${idxA + 1}`;
                  const teamB = activeTeams[idxB] || `Team ${idxB + 1}`;
                  const winner = qfWinners[matchIdx];
                  return (
                    <div
                      key={matchIdx}
                      className="space-y-1 rounded-xl border border-violet-500/20 bg-[#121218] p-2"
                    >
                      {[
                        { idx: idxA, name: teamA },
                        { idx: idxB, name: teamB },
                      ].map((slot) => (
                        <button
                          key={slot.idx}
                          type="button"
                          onClick={() => pickQfWinner(matchIdx, slot.idx)}
                          className={cn(
                            'flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold transition',
                            winner === slot.idx
                              ? 'bg-[#F59E0B] text-black'
                              : 'bg-[#1E1B2E]/80 text-zinc-200 hover:bg-[#9D4EDD]/25'
                          )}
                        >
                          <span className="truncate">{slot.name}</span>
                          {winner === slot.idx && <Check className="h-3.5 w-3.5 shrink-0" />}
                        </button>
                      ))}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Semifinals */}
            <div className="space-y-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#c77dff]">
                Semifinals
              </p>
              {[0, 1].map((sfIdx) => {
                const [teamA, teamB] = sfSlotTeams[sfIdx];
                const winner = sfWinners[sfIdx];
                return (
                  <div
                    key={sfIdx}
                    className="space-y-1 rounded-xl border border-[#9D4EDD]/30 bg-[#121218] p-2.5"
                  >
                    {[teamA, teamB].map((teamName, slotIdx) => {
                      const isWinner = Boolean(teamName && winner === teamName);
                      return (
                        <button
                          key={slotIdx}
                          type="button"
                          disabled={!teamName}
                          onClick={() => pickSfWinner(sfIdx, teamName)}
                          className={cn(
                            'flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs font-semibold transition disabled:opacity-45',
                            isWinner
                              ? 'bg-[#9D4EDD] text-white'
                              : 'bg-[#1E1B2E] text-zinc-200 hover:bg-[#9D4EDD]/30'
                          )}
                        >
                          <span className="truncate">{teamName ?? 'Awaiting winner...'}</span>
                          {isWinner && <Check className="h-3.5 w-3.5 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>

            {/* Grand Finals */}
            <div className="space-y-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-fuchsia-300">
                Grand Finals
              </p>
              <div className="space-y-1.5 rounded-xl border border-fuchsia-500/35 bg-[#121218] p-3">
                {finalPair.map((finalist, idx) => {
                  const isChamp = Boolean(finalist && champion === finalist);
                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={!finalist}
                      onClick={() => finalist && setChampion(finalist)}
                      className={cn(
                        'flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-xs font-bold transition disabled:opacity-45',
                        isChamp
                          ? 'bg-[#F59E0B] text-black shadow-[0_0_16px_rgba(245,158,11,0.45)]'
                          : 'bg-[#1E1B2E] text-zinc-100 hover:bg-[#9D4EDD]/30'
                      )}
                    >
                      <span className="truncate">{finalist ?? 'Awaiting finalist...'}</span>
                      {isChamp && <Trophy className="h-4 w-4 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Champion Podium */}
            <div className="space-y-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
                🏆 Champion
              </p>
              <div className="flex flex-col items-center justify-center rounded-2xl border border-amber-500/40 bg-gradient-to-br from-[#281f16] via-[#1b152a] to-[#121218] p-5 text-center shadow-lg">
                <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F59E0B]/20 text-[#F59E0B]">
                  <Trophy className="h-6 w-6" />
                </div>
                <p className="text-sm font-extrabold text-white">
                  {champion || 'TBD'}
                </p>
                <p className="mt-1 text-[11px] text-zinc-400">
                  {champion ? 'Tournament Winner' : 'Select round winners to crown champion'}
                </p>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
