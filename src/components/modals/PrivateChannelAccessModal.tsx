import { useEffect, useState } from 'react';
import { Loader2, Lock, X } from 'lucide-react';
import type { ServerChannel, UserProfile } from '../../types';
import { UserAvatar } from '../common/UserAvatar';

interface PrivateChannelAccessModalProps {
  open: boolean;
  channel: ServerChannel | null;
  members: UserProfile[];
  onClose: () => void;
  onSaveAccess: (channelId: string, allowedUserIds: string[]) => Promise<void> | void;
}

export function PrivateChannelAccessModal({
  open,
  channel,
  members,
  onClose,
  onSaveAccess,
}: PrivateChannelAccessModalProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open && channel) {
      setSelectedIds(channel.allowedMemberIds ?? []);
      setError(null);
    }
  }, [open, channel]);

  if (!open || !channel) return null;

  const toggleUser = (userId: string) => {
    setSelectedIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      await onSaveAccess(channel.id, selectedIds);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update channel access.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-violet-500/25 bg-[#151221] p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 text-amber-300">
              <Lock className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Private Channel Access</h3>
              <p className="text-xs text-zinc-400">#{channel.name}</p>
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

        {error && (
          <p className="mb-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
            {error}
          </p>
        )}

        <p className="mb-3 text-xs text-zinc-400">
          Owners and Admins always have access. Choose which Moderators or Members can access this private channel:
        </p>

        <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
          {members.map((member) => {
            const isAutoStaff = member.role === 'Owner' || member.role === 'Admin';
            const checked = isAutoStaff || selectedIds.includes(member.id);
            return (
              <label
                key={member.id}
                className="flex cursor-pointer items-center justify-between rounded-xl border border-violet-500/10 bg-[#100d1a] px-3 py-2"
              >
                <div className="flex items-center gap-2.5">
                  <UserAvatar user={member} size="sm" />
                  <div>
                    <p className="text-xs font-semibold text-white">{member.displayName}</p>
                    <p className="text-[10px] text-zinc-400">{member.role ?? 'Member'}</p>
                  </div>
                </div>
                <input
                  type="checkbox"
                  disabled={isAutoStaff}
                  checked={checked}
                  onChange={() => toggleUser(member.id)}
                  className="h-4 w-4 accent-violet-500 disabled:opacity-50"
                />
              </label>
            );
          })}
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl px-4 py-2 text-xs font-semibold text-zinc-400 hover:text-white"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 px-5 py-2 text-xs font-semibold text-white hover:brightness-110 disabled:opacity-60"
          >
            {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Save Access
          </button>
        </div>
      </div>
    </div>
  );
}
