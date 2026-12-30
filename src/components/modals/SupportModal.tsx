import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  HelpCircle,
  LifeBuoy,
  Loader2,
  MessageSquarePlus,
  ShieldCheck,
  Ticket,
  X,
} from 'lucide-react';
import {
  createSupportTicketInDb,
  detectBrowserDeviceInfo,
  fetchAllSupportTicketsAdmin,
  fetchMySupportTickets,
  updateSupportTicketAdminInDb,
} from '../../services/supportService';
import type {
  SupportTicket,
  SupportTicketCategory,
  SupportTicketStatus,
  UserProfile,
} from '../../types';
import { cn } from '../../lib/cn';

type SupportTab = 'faq' | 'report' | 'tickets' | 'admin';

const FAQ_ITEMS = [
  {
    id: 'av',
    question: 'Audio / Video Permissions & Voice Rooms',
    answer:
      'Make sure you open MyChat over HTTPS (https://mychat-rosy-pi.vercel.app) and allow Microphone & Camera permissions in your browser site settings. If another app is using your camera, close it and rejoin the voice room. You can also toggle Noise Suppression in User Settings → Notifications.',
  },
  {
    id: 'pwa',
    question: 'Installing MyChat on Phone or Desktop (PWA)',
    answer:
      'On Android Chrome: tap the browser menu (⋮) → "Install app" or tap the Download icon in the left server rail. On iPhone/iPad Safari: tap Share → "Add to Home Screen". On Desktop Chrome/Edge: click the Install icon in the address bar.',
  },
  {
    id: 'invites',
    question: 'Invite Codes, Private Channels & Custom Icons',
    answer:
      'Click "+" in the left server rail to create or join a server. Owners & Admins can copy or regenerate invite codes inside "Server Settings & Members" (person+ icon). Owners can also upload custom Server Icons there, and everyone can upload a Profile DP in User Settings → My Account.',
  },
];

const CATEGORIES: SupportTicketCategory[] = [
  'Audio/Video Issue',
  'Account/DP',
  'Bug Report',
  'Feature Request',
];

function StatusBadge({ status }: { status: SupportTicketStatus }) {
  if (status === 'resolved') {
    return (
      <span className="rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-300">
        Resolved
      </span>
    );
  }
  if (status === 'in_progress') {
    return (
      <span className="rounded-full border border-amber-500/30 bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-amber-300">
        In Progress
      </span>
    );
  }
  return (
    <span className="rounded-full border border-violet-500/30 bg-violet-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-violet-200">
      Open
    </span>
  );
}

interface SupportModalProps {
  open: boolean;
  isSupabaseSession: boolean;
  currentUser: UserProfile;
  onClose: () => void;
}

export function SupportModal({
  open,
  isSupabaseSession,
  currentUser,
  onClose,
}: SupportModalProps) {
  const [tab, setTab] = useState<SupportTab>('faq');
  const [openFaqId, setOpenFaqId] = useState<string>('av');

  // Report form
  const [category, setCategory] = useState<SupportTicketCategory>('Audio/Video Issue');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [deviceInfo] = useState(() => detectBrowserDeviceInfo());
  const [submitting, setSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Tickets lists
  const [myTickets, setMyTickets] = useState<SupportTicket[]>([]);
  const [adminTickets, setAdminTickets] = useState<SupportTicket[]>([]);
  const [loadingTickets, setLoadingTickets] = useState(false);
  const [adminDrafts, setAdminDrafts] = useState<
    Record<string, { status: SupportTicketStatus; adminReply: string }>
  >({});
  const [savingTicketId, setSavingTicketId] = useState<string | null>(null);

  const loadTickets = useCallback(async () => {
    if (!isSupabaseSession) return;
    setLoadingTickets(true);
    setError(null);
    try {
      const mine = await fetchMySupportTickets(currentUser.id);
      setMyTickets(mine);

      if (currentUser.isAdmin) {
        const all = await fetchAllSupportTicketsAdmin();
        setAdminTickets(all);
        const drafts: Record<string, { status: SupportTicketStatus; adminReply: string }> = {};
        for (const t of all) {
          drafts[t.id] = { status: t.status, adminReply: t.adminReply };
        }
        setAdminDrafts(drafts);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load support tickets.');
    } finally {
      setLoadingTickets(false);
    }
  }, [isSupabaseSession, currentUser.id, currentUser.isAdmin]);

  useEffect(() => {
    if (open) {
      setError(null);
      setSubmitSuccess(null);
      if (isSupabaseSession) {
        void loadTickets();
      }
    }
  }, [open, isSupabaseSession, loadTickets]);

  if (!open) return null;

  const handleSubmitTicket = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitSuccess(null);

    if (!isSupabaseSession) {
      setError('Please sign in to submit a support ticket.');
      return;
    }
    if (subject.trim().length < 2) {
      setError('Please enter a short subject (at least 2 characters).');
      return;
    }
    if (description.trim().length < 5) {
      setError('Please describe the problem (at least 5 characters).');
      return;
    }

    setSubmitting(true);
    try {
      await createSupportTicketInDb({
        userId: currentUser.id,
        category,
        subject,
        description,
        deviceInfo,
      });
      setSubject('');
      setDescription('');
      setSubmitSuccess('Support ticket submitted! You can track replies in "My Tickets".');
      await loadTickets();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit support ticket.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdminSaveTicket = async (ticketId: string) => {
    const draft = adminDrafts[ticketId];
    if (!draft) return;
    setSavingTicketId(ticketId);
    setError(null);
    try {
      await updateSupportTicketAdminInDb({
        ticketId,
        status: draft.status,
        adminReply: draft.adminReply,
      });
      await loadTickets();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update ticket.');
    } finally {
      setSavingTicketId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="flex h-[580px] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-violet-500/25 bg-[#13101d] shadow-2xl md:flex-row">
        {/* Sidebar */}
        <aside className="flex w-full shrink-0 flex-row gap-1 overflow-x-auto border-b border-violet-500/15 bg-[#0e0c16] p-3 md:w-56 md:flex-col md:border-b-0 md:border-r">
          <p className="hidden px-2.5 pb-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 md:block">
            Help & Support
          </p>

          {(
            [
              ['faq', 'Quick FAQ', HelpCircle],
              ['report', 'Report a Problem', MessageSquarePlus],
              ['tickets', `My Tickets (${myTickets.length})`, Ticket],
            ] as const
          ).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={cn(
                'flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold transition',
                tab === key
                  ? 'border border-violet-500/30 bg-violet-600/25 text-white'
                  : 'text-zinc-400 hover:bg-[#1a1628] hover:text-zinc-100'
              )}
            >
              <Icon className="h-4 w-4 text-violet-400" />
              {label}
            </button>
          ))}

          {currentUser.isAdmin && (
            <button
              type="button"
              onClick={() => setTab('admin')}
              className={cn(
                'flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold transition',
                tab === 'admin'
                  ? 'border border-amber-400/35 bg-amber-500/20 text-amber-100'
                  : 'text-amber-300/80 hover:bg-[#1a1628] hover:text-amber-200'
              )}
            >
              <ShieldCheck className="h-4 w-4 text-amber-400" />
              Admin ({adminTickets.length})
            </button>
          )}
        </aside>

        {/* Body */}
        <div className="flex flex-1 flex-col overflow-hidden">
          <div className="flex items-center justify-between border-b border-violet-500/15 px-6 py-4">
            <div className="flex items-center gap-2.5">
              <LifeBuoy className="h-5 w-5 text-violet-400" />
              <div>
                <h3 className="text-base font-bold text-white">
                  {tab === 'faq' && 'Troubleshooting FAQ'}
                  {tab === 'report' && 'Report a Problem / Contact Support'}
                  {tab === 'tickets' && 'My Support Tickets'}
                  {tab === 'admin' && 'Support Admin Queue'}
                </h3>
                <p className="text-[11px] text-zinc-400">
                  Need instant help? Try MyChat AI in Home → MyChat AI
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-zinc-400 hover:bg-violet-500/15 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto p-6">
            {error && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
                {error}
              </div>
            )}

            {submitSuccess && (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200">
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                <span>{submitSuccess}</span>
              </div>
            )}

            {tab === 'faq' && (
              <div className="space-y-2.5">
                {FAQ_ITEMS.map((item) => {
                  const expanded = openFaqId === item.id;
                  return (
                    <div
                      key={item.id}
                      className="overflow-hidden rounded-xl border border-violet-500/20 bg-[#181426]"
                    >
                      <button
                        type="button"
                        onClick={() => setOpenFaqId(expanded ? '' : item.id)}
                        className="flex w-full items-center justify-between px-4 py-3 text-left text-sm font-semibold text-white hover:bg-violet-500/10"
                      >
                        <span>{item.question}</span>
                        <ChevronDown
                          className={cn(
                            'h-4 w-4 text-violet-300 transition-transform',
                            expanded && 'rotate-180'
                          )}
                        />
                      </button>
                      {expanded && (
                        <div className="border-t border-violet-500/15 px-4 py-3 text-xs leading-relaxed text-zinc-300">
                          {item.answer}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {tab === 'report' && (
              <form onSubmit={handleSubmitTicket} className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as SupportTicketCategory)}
                    className="w-full rounded-xl border border-violet-500/20 bg-[#0d0b14] px-3.5 py-2.5 text-sm text-zinc-100 focus:border-violet-400 focus:outline-none"
                  >
                    {CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                    Subject
                  </label>
                  <input
                    type="text"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="Brief summary of the issue or request"
                    className="w-full rounded-xl border border-violet-500/20 bg-[#0d0b14] px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-violet-400 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                    Description
                  </label>
                  <textarea
                    rows={4}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Steps to reproduce, what happened, and what you expected..."
                    className="w-full rounded-xl border border-violet-500/20 bg-[#0d0b14] px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-violet-400 focus:outline-none"
                  />
                </div>

                <div className="rounded-xl border border-violet-500/15 bg-[#0e0c17] p-3">
                  <p className="text-[11px] font-semibold text-zinc-400">
                    Auto-attached Browser & Device Info
                  </p>
                  <p className="mt-1 break-all font-mono text-[10px] text-zinc-500">
                    {deviceInfo}
                  </p>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 px-5 py-2.5 text-xs font-semibold text-white hover:brightness-110 disabled:opacity-60"
                  >
                    {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    Submit Ticket
                  </button>
                </div>
              </form>
            )}

            {tab === 'tickets' && (
              <div className="space-y-3">
                {loadingTickets ? (
                  <div className="flex items-center justify-center gap-2 py-10 text-xs text-zinc-400">
                    <Loader2 className="h-4 w-4 animate-spin text-violet-400" />
                    Loading your tickets...
                  </div>
                ) : myTickets.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-violet-500/20 p-8 text-center text-xs text-zinc-400">
                    You haven’t submitted any support tickets yet.
                  </div>
                ) : (
                  myTickets.map((ticket) => (
                    <div
                      key={ticket.id}
                      className="rounded-xl border border-violet-500/20 bg-[#181426] p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="text-[11px] font-medium text-violet-300">
                            {ticket.category}
                          </span>
                          <h4 className="text-sm font-bold text-white">{ticket.subject}</h4>
                        </div>
                        <StatusBadge status={ticket.status} />
                      </div>
                      <p className="mt-2 whitespace-pre-wrap text-xs text-zinc-300">
                        {ticket.description}
                      </p>
                      <p className="mt-2 text-[10px] text-zinc-500">
                        Submitted {new Date(ticket.createdAt).toLocaleString()}
                      </p>

                      {ticket.adminReply && (
                        <div className="mt-3 rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3">
                          <p className="text-[11px] font-semibold text-emerald-300">
                            Support Reply
                          </p>
                          <p className="mt-1 whitespace-pre-wrap text-xs text-emerald-100">
                            {ticket.adminReply}
                          </p>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}

            {tab === 'admin' && currentUser.isAdmin && (
              <div className="space-y-3">
                {loadingTickets ? (
                  <div className="flex items-center justify-center gap-2 py-10 text-xs text-zinc-400">
                    <Loader2 className="h-4 w-4 animate-spin text-amber-400" />
                    Loading all tickets...
                  </div>
                ) : adminTickets.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-violet-500/20 p-8 text-center text-xs text-zinc-400">
                    No support tickets submitted yet.
                  </div>
                ) : (
                  adminTickets.map((ticket) => {
                    const draft = adminDrafts[ticket.id] ?? {
                      status: ticket.status,
                      adminReply: ticket.adminReply,
                    };
                    return (
                      <div
                        key={ticket.id}
                        className="rounded-xl border border-violet-500/20 bg-[#181426] p-4 space-y-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="text-[11px] text-violet-300">
                              {ticket.category} • From{' '}
                              <strong className="text-white">
                                {ticket.authorName || 'User'}
                              </strong>{' '}
                              (@{ticket.authorUsername || 'unknown'})
                            </p>
                            <h4 className="text-sm font-bold text-white">{ticket.subject}</h4>
                          </div>
                          <StatusBadge status={ticket.status} />
                        </div>

                        <p className="whitespace-pre-wrap text-xs text-zinc-300">
                          {ticket.description}
                        </p>
                        {ticket.deviceInfo && (
                          <p className="break-all font-mono text-[10px] text-zinc-500">
                            Device: {ticket.deviceInfo}
                          </p>
                        )}

                        <div className="grid gap-2 border-t border-violet-500/15 pt-3 sm:grid-cols-[160px_1fr]">
                          <select
                            value={draft.status}
                            onChange={(e) =>
                              setAdminDrafts((prev) => ({
                                ...prev,
                                [ticket.id]: {
                                  ...draft,
                                  status: e.target.value as SupportTicketStatus,
                                },
                              }))
                            }
                            className="rounded-lg border border-violet-500/25 bg-[#0d0b14] px-2.5 py-2 text-xs text-zinc-100 focus:border-violet-400 focus:outline-none"
                          >
                            <option value="open">Open</option>
                            <option value="in_progress">In Progress</option>
                            <option value="resolved">Resolved</option>
                          </select>

                          <input
                            type="text"
                            value={draft.adminReply}
                            onChange={(e) =>
                              setAdminDrafts((prev) => ({
                                ...prev,
                                [ticket.id]: {
                                  ...draft,
                                  adminReply: e.target.value,
                                },
                              }))
                            }
                            placeholder="Write support reply..."
                            className="rounded-lg border border-violet-500/25 bg-[#0d0b14] px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-violet-400 focus:outline-none"
                          />
                        </div>

                        <div className="flex justify-end">
                          <button
                            type="button"
                            disabled={savingTicketId === ticket.id}
                            onClick={() => void handleAdminSaveTicket(ticket.id)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-60"
                          >
                            {savingTicketId === ticket.id && (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            )}
                            Save Reply & Status
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
