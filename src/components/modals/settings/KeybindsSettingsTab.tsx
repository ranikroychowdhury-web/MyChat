import { useEffect, useState } from 'react';
import { Keyboard, RotateCcw } from 'lucide-react';
import {
  buildShortcutFromEvent,
  DEFAULT_SHORTCUTS,
  saveUserPreferences,
  useUserPreferences,
  type ShortcutActionId,
} from '../../../utils/userPreferences';
import { cn } from '../../../lib/cn';

const SHORTCUT_META: Array<{
  id: ShortcutActionId;
  title: string;
  description: string;
}> = [
  {
    id: 'quickJump',
    title: 'Quick Jump / Message Search',
    description: 'Open Message Search inside channels/DMs or jump to Discover.',
  },
  {
    id: 'toggleMute',
    title: 'Mute / Unmute Voice',
    description: 'Quickly toggle microphone mute state during voice sessions.',
  },
  {
    id: 'closeModal',
    title: 'Close Modal / Drawer',
    description: 'Dismiss the active popup, drawer, lightbox, or settings modal.',
  },
  {
    id: 'newLine',
    title: 'New Line in Message Box',
    description: 'Insert a line break while composing without sending the message.',
  },
];

export function KeybindsSettingsTab() {
  const prefs = useUserPreferences();
  const [capturingId, setCapturingId] = useState<ShortcutActionId | null>(null);
  const [resetToast, setResetToast] = useState(false);

  useEffect(() => {
    if (!capturingId) return;

    const handleKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();

      if (e.key === 'Escape' && !e.ctrlKey && !e.shiftKey && !e.altKey) {
        if (capturingId !== 'closeModal') {
          setCapturingId(null);
          return;
        }
      }

      const nextBinding = buildShortcutFromEvent(e);
      if (!nextBinding) return;

      saveUserPreferences({
        shortcuts: {
          ...prefs.shortcuts,
          [capturingId]: nextBinding,
        },
      });
      setCapturingId(null);
    };

    window.addEventListener('keydown', handleKey, true);
    return () => window.removeEventListener('keydown', handleKey, true);
  }, [capturingId, prefs.shortcuts]);

  const handleResetDefaults = () => {
    saveUserPreferences({ shortcuts: DEFAULT_SHORTCUTS });
    setCapturingId(null);
    setResetToast(true);
    window.setTimeout(() => setResetToast(false), 2000);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#9D4EDD]/30 bg-[#1E1B2E] p-4 shadow-lg">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#9D4EDD]/20 text-[#e0aaff]">
            <Keyboard className="h-4 w-4" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-white">Keyboard Shortcuts</h4>
            <p className="text-[11px] text-zinc-400">
              Click any shortcut pill to customize, or restore MyChat defaults.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleResetDefaults}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#9D4EDD]/40 bg-[#121218] px-3 py-1.5 text-xs font-semibold text-purple-200 transition hover:border-[#9D4EDD] hover:text-white"
        >
          <RotateCcw className="h-3.5 w-3.5 text-[#c77dff]" />
          Reset to Defaults
        </button>
      </div>

      {resetToast && (
        <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/15 px-3.5 py-2 text-xs font-semibold text-emerald-200">
          All keybinds restored to defaults!
        </div>
      )}

      <div className="space-y-2.5">
        {SHORTCUT_META.map((item) => {
          const binding = prefs.shortcuts[item.id] ?? DEFAULT_SHORTCUTS[item.id];
          const isCapturing = capturingId === item.id;
          return (
            <div
              key={item.id}
              data-keybind-capture={isCapturing ? 'true' : undefined}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-violet-500/20 bg-[#1E1B2E] px-4 py-3.5"
            >
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-white">{item.title}</p>
                <p className="text-xs text-zinc-400">{item.description}</p>
              </div>
              <button
                type="button"
                onClick={() => setCapturingId((prev) => (prev === item.id ? null : item.id))}
                className={cn(
                  'shrink-0 rounded-xl border px-3 py-1.5 font-mono text-xs font-bold transition',
                  isCapturing
                    ? 'animate-pulse border-[#c77dff] bg-[#9D4EDD]/30 text-white'
                    : 'border-[#9D4EDD]/45 bg-[#121218] text-[#e0aaff] hover:border-[#9D4EDD]'
                )}
              >
                {isCapturing ? 'Press keys...' : binding.label}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
