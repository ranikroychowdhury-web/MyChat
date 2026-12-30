import { useState, type FormEvent } from 'react';
import {
  Bot,
  Check,
  Loader2,
  Megaphone,
  Plus,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { Server } from '../../types';
import { formatBotMessageToken } from '../../utils/botEngine';
import type { AutoReplyRule } from '../../utils/hubStorage';
import { HubHeader } from './HubHeader';

interface BotStudioViewProps {
  activeServer: Server | null;
  canManageBot: boolean;
  currentUserName: string;
  autoReplies: AutoReplyRule[];
  onSaveAutoReplies: (next: AutoReplyRule[]) => void;
  onPostToGeneral: (content: string) => Promise<void>;
  onBack: () => void;
  onOpenMobileMenu: () => void;
  hasUnreadIndicator?: boolean;
}

export function BotStudioView({
  activeServer,
  canManageBot,
  currentUserName,
  autoReplies,
  onSaveAutoReplies,
  onPostToGeneral,
  onBack,
  onOpenMobileMenu,
  hasUnreadIndicator = false,
}: BotStudioViewProps) {
  const [triggerInput, setTriggerInput] = useState('');
  const [responseInput, setResponseInput] = useState('');
  const [ruleError, setRuleError] = useState<string | null>(null);

  // Match Announcement Generator state
  const [annGame, setAnnGame] = useState('Free Fire');
  const [annMode, setAnnMode] = useState('4v4 Custom Room');
  const [annTime, setAnnTime] = useState('9:00 PM IST');
  const [annCode, setAnnCode] = useState('');
  const [annNotes, setAnnNotes] = useState('Join Voice Lobby 10 minutes before start!');
  const [postingAnn, setPostingAnn] = useState(false);
  const [annFeedback, setAnnFeedback] = useState<string | null>(null);

  const handleAddRule = (e: FormEvent) => {
    e.preventDefault();
    setRuleError(null);
    const cleanTrigger = triggerInput.trim().split(/\s+/)[0].toLowerCase();
    const cleanResp = responseInput.trim();
    if (!cleanTrigger || !cleanResp) {
      setRuleError('Enter both a keyword trigger (e.g. !rules) and a bot response.');
      return;
    }
    if (autoReplies.some((r) => r.trigger.toLowerCase() === cleanTrigger)) {
      setRuleError(`Trigger "${cleanTrigger}" already exists.`);
      return;
    }

    const next: AutoReplyRule[] = [
      {
        id: `rule-${Date.now()}`,
        trigger: cleanTrigger,
        response: cleanResp,
        enabled: true,
        createdBy: currentUserName,
      },
      ...autoReplies,
    ];
    onSaveAutoReplies(next);
    setTriggerInput('');
    setResponseInput('');
  };

  const handlePostAnnouncement = async (e: FormEvent) => {
    e.preventDefault();
    setAnnFeedback(null);
    setPostingAnn(true);
    try {
      const metaPairs: Array<{ label: string; value: string }> = [
        { label: 'Game', value: annGame.trim() || 'Squad Match' },
        { label: 'Mode', value: annMode.trim() || 'Custom' },
        { label: 'Start Time', value: annTime.trim() || 'Soon' },
      ];
      if (annCode.trim()) {
        metaPairs.push({ label: 'Room Code', value: annCode.trim() });
      }

      const token = formatBotMessageToken({
        botId: 'mychat-bot',
        kind: 'announcement',
        triggeredBy: currentUserName,
        title: `Match Announcement: ${annGame.trim() || 'Squad Session'}`,
        body: annNotes.trim() || undefined,
        metaPairs,
      });

      await onPostToGeneral(token);
      setAnnFeedback('Match announcement posted to #general!');
      window.setTimeout(() => setAnnFeedback(null), 2600);
    } catch (err) {
      setAnnFeedback(
        err instanceof Error ? err.message : 'Unable to post announcement.'
      );
    } finally {
      setPostingAnn(false);
    }
  };

  return (
    <div className="flex min-h-0 w-full max-w-full min-w-0 flex-1 flex-col overflow-hidden bg-[#121218]">
      <HubHeader
        title="AI Coach & Bot Studio"
        subtitle={
          activeServer
            ? `${activeServer.name} • Keyword Auto-Replies & Match Announcements`
            : 'Custom Keyword Auto-Replies & Match Announcements'
        }
        icon={<Sparkles className="h-4 w-4 text-[#e0aaff]" />}
        iconWrapperClass="bg-[#9D4EDD]/25 text-[#e0aaff]"
        onBack={onBack}
        onOpenMobileMenu={onOpenMobileMenu}
        hasUnreadIndicator={hasUnreadIndicator}
      />

      <div className="w-full max-w-full min-w-0 flex-1 space-y-5 overflow-y-auto overflow-x-hidden p-3.5 sm:p-6">
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* Custom Keyword Auto-Replies */}
          <section className="flex min-w-0 flex-col gap-4 rounded-2xl border border-[#9D4EDD]/35 bg-[#1E1B2E] p-4 shadow-lg">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-bold text-white">
                <Bot className="h-4 w-4 text-[#c77dff]" />
                Custom Keyword Auto-Replies
              </h2>
              <p className="mt-1 text-xs text-zinc-300">
                Whenever someone types a trigger like <code className="text-[#e0aaff]">!rules</code> or{' '}
                <code className="text-[#e0aaff]">!uid</code> in chat, MyChat Bot automatically replies.
              </p>
            </div>

            {canManageBot && (
              <form onSubmit={handleAddRule} className="space-y-2.5 rounded-xl border border-violet-500/20 bg-[#121218] p-3">
                <input
                  type="text"
                  value={triggerInput}
                  onChange={(e) => setTriggerInput(e.target.value)}
                  placeholder="Trigger keyword (e.g. !rules, !discord, !room)"
                  className="w-full rounded-lg border border-violet-500/25 bg-[#1E1B2E] px-3 py-1.5 font-mono text-xs text-white placeholder:font-sans placeholder:text-zinc-500 focus:border-[#9D4EDD] focus:outline-none"
                />
                <textarea
                  rows={2}
                  value={responseInput}
                  onChange={(e) => setResponseInput(e.target.value)}
                  placeholder="Bot auto-reply message..."
                  className="w-full rounded-lg border border-violet-500/25 bg-[#1E1B2E] px-3 py-1.5 text-xs text-white placeholder:text-zinc-500 focus:border-[#9D4EDD] focus:outline-none"
                />
                {ruleError && <p className="text-[11px] text-rose-300">{ruleError}</p>}
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#9D4EDD] px-3.5 py-1.5 text-xs font-bold text-white hover:brightness-110"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Auto-Reply
                </button>
              </form>
            )}

            <div className="space-y-2">
              {autoReplies.map((rule) => (
                <div
                  key={rule.id}
                  className="flex items-start justify-between gap-2.5 rounded-xl border border-[#9D4EDD]/25 bg-[#121218] p-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <code className="rounded-md border border-[#9D4EDD]/50 bg-[#9D4EDD]/20 px-2 py-0.5 font-mono text-xs font-bold text-[#e0aaff]">
                        {rule.trigger}
                      </code>
                      <span className="text-[10px] text-zinc-500">by {rule.createdBy}</span>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-zinc-200 break-words">
                      {rule.response}
                    </p>
                  </div>

                  {canManageBot && (
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          onSaveAutoReplies(
                            autoReplies.map((r) =>
                              r.id === rule.id ? { ...r, enabled: !r.enabled } : r
                            )
                          )
                        }
                        className={
                          rule.enabled
                            ? 'rounded-lg bg-emerald-500/20 px-2 py-1 text-[10px] font-bold text-emerald-300'
                            : 'rounded-lg bg-zinc-800 px-2 py-1 text-[10px] font-semibold text-zinc-400'
                        }
                      >
                        {rule.enabled ? 'ON' : 'OFF'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onSaveAutoReplies(autoReplies.filter((r) => r.id !== rule.id))
                        }
                        className="rounded-lg p-1 text-zinc-400 hover:bg-rose-500/20 hover:text-rose-300"
                        title="Delete trigger"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>

          {/* 1-Tap Match Announcement Generator */}
          <section className="flex min-w-0 flex-col gap-4 rounded-2xl border border-[#9D4EDD]/35 bg-[#1E1B2E] p-4 shadow-lg">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-bold text-white">
                <Megaphone className="h-4 w-4 text-[#c77dff]" />
                1-Tap Match Announcement Generator
              </h2>
              <p className="mt-1 text-xs text-zinc-300">
                Publish a formatted match &amp; scrim announcement embed straight into #general.
              </p>
            </div>

            <form onSubmit={(e) => void handlePostAnnouncement(e)} className="space-y-3">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                    Game
                  </label>
                  <input
                    type="text"
                    value={annGame}
                    onChange={(e) => setAnnGame(e.target.value)}
                    className="w-full rounded-xl border border-violet-500/25 bg-[#121218] px-3 py-2 text-xs text-white focus:border-[#9D4EDD] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                    Mode
                  </label>
                  <input
                    type="text"
                    value={annMode}
                    onChange={(e) => setAnnMode(e.target.value)}
                    className="w-full rounded-xl border border-violet-500/25 bg-[#121218] px-3 py-2 text-xs text-white focus:border-[#9D4EDD] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                    Match Time
                  </label>
                  <input
                    type="text"
                    value={annTime}
                    onChange={(e) => setAnnTime(e.target.value)}
                    className="w-full rounded-xl border border-violet-500/25 bg-[#121218] px-3 py-2 text-xs text-white focus:border-[#9D4EDD] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                    Room Code (Optional)
                  </label>
                  <input
                    type="text"
                    value={annCode}
                    onChange={(e) => setAnnCode(e.target.value)}
                    placeholder="e.g. 482910"
                    className="w-full rounded-xl border border-violet-500/25 bg-[#121218] px-3 py-2 font-mono text-xs text-white placeholder:font-sans placeholder:text-zinc-500 focus:border-[#9D4EDD] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                  Announcement Details
                </label>
                <textarea
                  rows={3}
                  value={annNotes}
                  onChange={(e) => setAnnNotes(e.target.value)}
                  className="w-full rounded-xl border border-violet-500/25 bg-[#121218] px-3 py-2 text-xs text-white focus:border-[#9D4EDD] focus:outline-none"
                />
              </div>

              {annFeedback && (
                <p className="text-xs font-semibold text-[#e0aaff]">{annFeedback}</p>
              )}

              <button
                type="submit"
                disabled={postingAnn}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#9D4EDD] px-4 py-2.5 text-xs font-bold text-white shadow-[0_0_16px_rgba(157,78,221,0.45)] transition hover:brightness-110 disabled:opacity-60"
              >
                {postingAnn ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : annFeedback ? (
                  <Check className="h-4 w-4" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                Post Announcement to #general
              </button>
            </form>
          </section>
        </div>
      </div>
    </div>
  );
}
