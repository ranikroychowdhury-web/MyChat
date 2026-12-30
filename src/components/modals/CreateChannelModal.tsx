import { useState, type FormEvent } from 'react';
import { Hash, Loader2, Lock, Volume2, X } from 'lucide-react';
import type { UserProfile } from '../../types';
import { UserAvatar } from '../common/UserAvatar';
import { cn } from '../../lib/cn';

interface CreateChannelModalProps {
  open: boolean;
  serverName: string;
  members: UserProfile[];
  currentUserId: string;
  onClose: () => void;
  onCreateChannel: (
    name: string,
    type: 'text' | 'voice',
    isPrivate: boolean,
    allowedUserIds: string[]
  ) => Promise<void> | void;
}

export function CreateChannelModal({
  open,
  serverName,
  members,
  currentUserId,
  onClose,
  onCreateChannel,
}: CreateChannelModalProps) {
  const [name, setName] = useState('');
  const [type, setType] = useState<'text' | 'voice'>('text');
  const [isPrivate, setIsPrivate] = useState(false);
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const toggleMember = (userId: string) => {
    setSelectedUserIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError('Please enter a channel name.');
      return;
    }

    const normalized =
      type === 'text' ? name.trim().toLowerCase().replace(/\s+/g, '-') : name.trim();

    setSubmitting(true);
    try {
      const allowList = isPrivate
        ? Array.from(new Set([currentUserId, ...selectedUserIds]))
        : [];
      await onCreateChannel(normalized, type, isPrivate, allowList);
      setName('');
      setIsPrivate(false);
      setSelectedUserIds([]);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create channel.');
    } finally {
      setSubmitting(false);
    }
  };

  const selectableMembers = members.filter(
    (m) => m.id !== currentUserId && m.role !== 'Owner' && m.role !== 'Admin'
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-violet-500/25 bg-[#151221] p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-lg font-bold text-white">Create Channel</h3>
            <p className="text-xs text-zinc-400">in {serverName}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-violet-500/15 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <p className="mb-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
            {error}
          </p>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <label className="block text-xs font-medium text-zinc-300">Channel Type</label>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setType('text')}
                className={cn(
                  'flex items-center gap-2.5 rounded-xl border p-3 text-left transition',
                  type === 'text'
                    ? 'border-violet-400 bg-violet-600/20 text-white'
                    : 'border-violet-500/15 bg-[#0d0b14] text-zinc-400 hover:text-zinc-200'
                )}
              >
                <Hash className="h-4 w-4 text-violet-400" />
                <div>
                  <p className="text-xs font-semibold">Text</p>
                  <p className="text-[10px] text-zinc-400">Messages & files</p>
                </div>
              </button>
              <button
                type="button"
                onClick={() => setType('voice')}
                className={cn(
                  'flex items-center gap-2.5 rounded-xl border p-3 text-left transition',
                  type === 'voice'
                    ? 'border-violet-400 bg-violet-600/20 text-white'
                    : 'border-violet-500/15 bg-[#0d0b14] text-zinc-400 hover:text-zinc-200'
                )}
              >
                <Volume2 className="h-4 w-4 text-violet-400" />
                <div>
                  <p className="text-xs font-semibold">Voice</p>
                  <p className="text-[10px] text-zinc-400">Audio, video & screen</p>
                </div>
              </button>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">Channel Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={type === 'text' ? 'e.g. announcements' : 'e.g. Study Room'}
              className="w-full rounded-xl border border-violet-500/20 bg-[#0d0b14] px-3.5 py-2.5 text-sm text-zinc-100 focus:border-violet-400 focus:outline-none"
            />
          </div>

          <label className="flex cursor-pointer items-center justify-between rounded-xl border border-violet-500/15 bg-[#0d0b14] p-3">
            <div className="flex items-center gap-2.5">
              <Lock className="h-4 w-4 text-amber-400" />
              <div>
                <p className="text-xs font-semibold text-white">Private Channel</p>
                <p className="text-[11px] text-zinc-400">
                  Only Owners, Admins, and selected members can view
                </p>
              </div>
            </div>
            <input
              type="checkbox"
              checked={isPrivate}
              onChange={(e) => setIsPrivate(e.target.checked)}
              className="h-4 w-4 accent-violet-500"
            />
          </label>

          {isPrivate && (
            <div className="rounded-xl border border-violet-500/20 bg-[#0d0b14] p-3">
              <p className="mb-2 text-xs font-semibold text-zinc-300">
                Allow Specific Members
              </p>
              {selectableMembers.length === 0 ? (
                <p className="text-[11px] text-zinc-500">
                  Owners and Admins automatically have access. Invite more members to grant individual access.
                </p>
              ) : (
                <div className="max-h-32 space-y-1.5 overflow-y-auto pr-1">
                  {selectableMembers.map((member) => (
                    <label
                      key={member.id}
                      className="flex cursor-pointer items-center justify-between rounded-lg px-2 py-1.5 hover:bg-violet-500/10"
                    >
                      <span className="flex items-center gap-2">
                        <UserAvatar user={member} size="xs" showStatus={false} />
                        <span className="text-xs text-zinc-200">{member.displayName}</span>
                      </span>
                      <input
                        type="checkbox"
                        checked={selectedUserIds.includes(member.id)}
                        onChange={() => toggleMember(member.id)}
                        className="h-3.5 w-3.5 accent-violet-500"
                      />
                    </label>
                  ))}
                </div>
              )}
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
              Create Channel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
