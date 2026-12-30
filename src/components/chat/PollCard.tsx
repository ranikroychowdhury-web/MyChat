import { BarChart2, Check } from 'lucide-react';
import type { Poll } from '../../types';
import { cn } from '../../lib/cn';

interface PollCardProps {
  poll: Poll;
  currentUserId: string;
  onVote: (pollId: string, optionId: string, allowMultiple: boolean) => Promise<void> | void;
}

export function PollCard({ poll, currentUserId, onVote }: PollCardProps) {
  const totalVotes = poll.votes.length;
  const uniqueVoters = new Set(poll.votes.map((v) => v.userId)).size;

  return (
    <div className="mt-1.5 w-full min-w-0 max-w-md overflow-hidden rounded-2xl border border-violet-500/25 bg-[#120f1e] p-4 shadow-md">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="flex items-start gap-2">
          <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-violet-500/20 text-violet-300">
            <BarChart2 className="h-4 w-4" />
          </div>
          <div>
            <p className="text-sm font-bold text-white">{poll.question}</p>
            <p className="text-[11px] text-zinc-400">
              {poll.allowMultiple ? 'Select one or more answers' : 'Select one answer'}
            </p>
          </div>
        </div>
      </div>

      <div className="space-y-2">
        {poll.options.map((opt) => {
          const optionVotes = poll.votes.filter((v) => v.optionId === opt.id);
          const count = optionVotes.length;
          const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
          const votedByMe = optionVotes.some((v) => v.userId === currentUserId);

          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => void onVote(poll.id, opt.id, poll.allowMultiple)}
              className={cn(
                'relative w-full overflow-hidden rounded-xl border px-3 py-2 text-left transition',
                votedByMe
                  ? 'border-violet-400/70 bg-violet-600/15 text-white'
                  : 'border-violet-500/20 bg-[#191528] text-zinc-200 hover:border-violet-400/45'
              )}
            >
              {/* Percentage bar */}
              <div
                className={cn(
                  'pointer-events-none absolute inset-y-0 left-0 transition-all duration-300',
                  votedByMe ? 'bg-violet-500/30' : 'bg-violet-500/15'
                )}
                style={{ width: `${pct}%` }}
              />

              <div className="relative z-10 flex items-center justify-between gap-2 text-xs">
                <span className="flex items-center gap-2 font-medium">
                  <span
                    className={cn(
                      'flex h-4 w-4 shrink-0 items-center justify-center rounded-full border',
                      votedByMe
                        ? 'border-violet-300 bg-violet-500 text-white'
                        : 'border-zinc-500 bg-transparent'
                    )}
                  >
                    {votedByMe && <Check className="h-2.5 w-2.5" />}
                  </span>
                  <span>{opt.text}</span>
                </span>
                <span className="shrink-0 font-semibold text-zinc-300">
                  {count} ({pct}%)
                </span>
              </div>
            </button>
          );
        })}
      </div>

      <div className="mt-3 flex items-center justify-between text-[11px] text-zinc-400">
        <span>
          {uniqueVoters} {uniqueVoters === 1 ? 'voter' : 'voters'} • {totalVotes}{' '}
          {totalVotes === 1 ? 'vote' : 'votes'}
        </span>
        <span className="text-violet-300/80">Click an option to vote</span>
      </div>
    </div>
  );
}
