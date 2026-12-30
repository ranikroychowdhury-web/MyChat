import { useState, type FormEvent } from 'react';
import { Compass, Loader2, Plus, X } from 'lucide-react';
import { cn } from '../../lib/cn';

const SERVER_COLOR_PRESETS = [
  'from-violet-600 to-fuchsia-600',
  'from-violet-600 to-indigo-600',
  'from-purple-600 to-pink-600',
  'from-indigo-600 to-cyan-600',
  'from-emerald-600 to-teal-600',
];

interface CreateServerModalProps {
  open: boolean;
  onClose: () => void;
  onCreateServer: (name: string, description: string, iconColor: string) => Promise<void> | void;
  onJoinServer: (inviteCode: string) => Promise<string | null> | string | null;
}

export function CreateServerModal({
  open,
  onClose,
  onCreateServer,
  onJoinServer,
}: CreateServerModalProps) {
  const [tab, setTab] = useState<'create' | 'join'>('create');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [iconColor, setIconColor] = useState(SERVER_COLOR_PRESETS[0]);
  const [inviteCode, setInviteCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      if (tab === 'create') {
        if (name.trim().length < 2) {
          setError('Please enter a server name (at least 2 characters).');
          return;
        }
        await onCreateServer(
          name.trim(),
          description.trim() || 'A MyChat community.',
          iconColor
        );
        setName('');
        setDescription('');
        onClose();
        return;
      }

      if (!inviteCode.trim()) {
        setError('Please enter an invite code.');
        return;
      }

      const err = await onJoinServer(inviteCode.trim());
      if (err) {
        setError(err);
      } else {
        setInviteCode('');
        onClose();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-violet-500/25 bg-[#151221] p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-lg font-bold text-white">
            {tab === 'create' ? 'Create a Server' : 'Join a Server'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-violet-500/15 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mb-5 grid grid-cols-2 gap-1 rounded-xl border border-violet-500/15 bg-[#0d0b14] p-1">
          <button
            type="button"
            onClick={() => {
              setTab('create');
              setError(null);
            }}
            className={cn(
              'flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition',
              tab === 'create' ? 'bg-violet-600 text-white' : 'text-zinc-400 hover:text-white'
            )}
          >
            <Plus className="h-3.5 w-3.5" /> Create New
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('join');
              setError(null);
            }}
            className={cn(
              'flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition',
              tab === 'join' ? 'bg-violet-600 text-white' : 'text-zinc-400 hover:text-white'
            )}
          >
            <Compass className="h-3.5 w-3.5" /> Join via Code
          </button>
        </div>

        {error && (
          <p className="mb-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
            {error}
          </p>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {tab === 'create' ? (
            <>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                  Server Name
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Purple Pixels Club"
                  className="w-full rounded-xl border border-violet-500/20 bg-[#0d0b14] px-3.5 py-2.5 text-sm text-zinc-100 focus:border-violet-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                  Description
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="What is this community about?"
                  className="w-full rounded-xl border border-violet-500/20 bg-[#0d0b14] px-3.5 py-2.5 text-sm text-zinc-100 focus:border-violet-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-2 block text-xs font-medium text-zinc-300">
                  Server Badge Color
                </label>
                <div className="flex gap-2.5">
                  {SERVER_COLOR_PRESETS.map((grad) => (
                    <button
                      key={grad}
                      type="button"
                      onClick={() => setIconColor(grad)}
                      className={cn(
                        'h-8 w-8 rounded-xl bg-gradient-to-br transition',
                        grad,
                        iconColor === grad && 'ring-2 ring-white ring-offset-2 ring-offset-[#151221]'
                      )}
                    />
                  ))}
                </div>
              </div>
            </>
          ) : (
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Invite Code
              </label>
              <input
                type="text"
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value)}
                placeholder="Paste a server invite code (e.g. MC-4F82A1)"
                className="w-full rounded-xl border border-violet-500/20 bg-[#0d0b14] px-3.5 py-2.5 text-sm text-zinc-100 focus:border-violet-400 focus:outline-none"
              />
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-4 py-2 text-xs font-semibold text-zinc-400 hover:text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 px-5 py-2 text-xs font-semibold text-white hover:brightness-110 disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {tab === 'create' ? 'Create Server' : 'Join Server'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
