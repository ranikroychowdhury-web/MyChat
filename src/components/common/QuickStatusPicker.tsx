import { useEffect, useState, type FormEvent } from 'react';
import { Check, Coffee, Flame, Gamepad2, Sparkles, Trash2, X } from 'lucide-react';
import {
  GAME_STATUS_LIST,
  QUICK_GAME_SUGGESTIONS,
  normalizeGameStatusState,
} from '../../data/gameStatus';
import type { GameStatusState, UserStatus } from '../../types';
import { cn } from '../../lib/cn';

interface QuickStatusPickerProps {
  currentStatus: UserStatus;
  currentStatusState?: GameStatusState;
  currentCustomStatus?: string;
  onSaveStatus: (patch: {
    status: UserStatus;
    statusState: GameStatusState;
    customStatus: string;
  }) => Promise<void> | void;
  onClose: () => void;
}

export function QuickStatusPicker({
  currentStatus,
  currentStatusState,
  currentCustomStatus,
  onSaveStatus,
  onClose,
}: QuickStatusPickerProps) {
  const [selectedState, setSelectedState] = useState<GameStatusState>(
    normalizeGameStatusState(currentStatusState, currentStatus)
  );
  const [customText, setCustomText] = useState(currentCustomStatus ?? '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setSelectedState(normalizeGameStatusState(currentStatusState, currentStatus));
    setCustomText(currentCustomStatus ?? '');
  }, [currentStatusState, currentStatus, currentCustomStatus]);

  const applyPreset = async (state: GameStatusState, mappedStatus: UserStatus) => {
    setSelectedState(state);
    setSaving(true);
    try {
      await onSaveStatus({
        status: mappedStatus,
        statusState: state,
        customStatus: customText.trim(),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const mapped = selectedState === 'afk' ? 'idle' : 'online';
    setSaving(true);
    try {
      await onSaveStatus({
        status: mapped,
        statusState: selectedState,
        customStatus: customText.trim(),
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleClear = async () => {
    setSelectedState('online');
    setCustomText('');
    setSaving(true);
    try {
      await onSaveStatus({
        status: 'online',
        statusState: 'online',
        customStatus: '',
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="w-full rounded-2xl border border-[#9D4EDD]/45 bg-[#1E1B2E] p-3 shadow-[0_12px_36px_rgba(0,0,0,0.6)]"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="mb-2.5 flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <Sparkles className="h-3.5 w-3.5 text-[#9D4EDD]" />
          <span className="text-xs font-bold text-white">Quick Game Status</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1 text-zinc-400 hover:bg-[#121218] hover:text-white"
          aria-label="Close status picker"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* 4 One-Tap Presets */}
      <div className="grid grid-cols-2 gap-1.5">
        {GAME_STATUS_LIST.map((preset) => {
          const isSelected = selectedState === preset.state;
          return (
            <button
              key={preset.state}
              type="button"
              disabled={saving}
              onClick={() => void applyPreset(preset.state, preset.mappedStatus)}
              className={cn(
                'flex items-center justify-between gap-1.5 rounded-xl border px-2.5 py-2 text-left text-[11px] font-semibold transition',
                isSelected
                  ? 'border-[#9D4EDD] bg-[#9D4EDD]/25 text-white shadow-[0_0_12px_rgba(157,78,221,0.35)]'
                  : 'border-violet-500/20 bg-[#121218] text-zinc-300 hover:border-[#9D4EDD]/50 hover:text-white'
              )}
            >
              <span className="flex min-w-0 items-center gap-1.5">
                <span className={cn('h-2 w-2 shrink-0 rounded-full', preset.dotClass)} />
                <span className="truncate">{preset.label}</span>
              </span>
              {preset.state === 'in_game' && <Gamepad2 className="h-3 w-3 shrink-0 text-[#9D4EDD]" />}
              {preset.state === 'lfg' && <Flame className="h-3 w-3 shrink-0 text-amber-400" />}
              {preset.state === 'afk' && <Coffee className="h-3 w-3 shrink-0 text-zinc-400" />}
            </button>
          );
        })}
      </div>

      {/* Custom Game Text Form */}
      <form onSubmit={handleSubmit} className="mt-2.5 space-y-2">
        <input
          type="text"
          maxLength={60}
          value={customText}
          onChange={(e) => setCustomText(e.target.value)}
          placeholder="e.g. Free Fire Ranked, Room Code: 4829"
          className="w-full rounded-xl border border-violet-500/25 bg-[#121218] px-2.5 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-[#9D4EDD] focus:outline-none"
        />

        {/* Quick suggestions */}
        <div className="flex flex-wrap gap-1">
          {QUICK_GAME_SUGGESTIONS.map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => {
                setCustomText(chip);
                if (selectedState === 'online') {
                  setSelectedState(chip.toLowerCase().includes('4th') ? 'lfg' : 'in_game');
                }
              }}
              className="rounded-md border border-violet-500/20 bg-[#121218] px-1.5 py-0.5 text-[10px] text-zinc-300 hover:border-[#9D4EDD]/50 hover:text-white"
            >
              {chip}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5 pt-0.5">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-[#9D4EDD] px-2.5 py-1.5 text-xs font-semibold text-white shadow-[0_0_14px_rgba(157,78,221,0.4)] transition hover:brightness-110 disabled:opacity-60"
          >
            <Check className="h-3.5 w-3.5" />
            {saving ? 'Saving...' : 'Save Status'}
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleClear()}
            className="inline-flex items-center justify-center gap-1 rounded-xl border border-violet-500/20 bg-[#121218] px-2.5 py-1.5 text-xs font-medium text-zinc-300 hover:border-rose-500/40 hover:text-rose-200 disabled:opacity-60"
            title="Clear custom status"
          >
            <Trash2 className="h-3 w-3" />
            Clear
          </button>
        </div>
      </form>
    </div>
  );
}
