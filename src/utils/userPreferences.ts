import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

export type AppLanguage = 'en' | 'bn' | 'hi';
export type TimeFormat = '12h' | '24h';
export type VoiceInputMode = 'open' | 'ptt';

export type ShortcutActionId = 'quickJump' | 'toggleMute' | 'closeModal' | 'newLine';

export interface KeybindConfig {
  code: string;
  key: string;
  ctrl: boolean;
  shift: boolean;
  alt: boolean;
  label: string;
}

export interface MyChatUserPreferences {
  voiceInputDeviceId: string;
  voiceOutputDeviceId: string;
  voiceInputVolume: number;
  voiceEchoCancellation: boolean;
  pttKeybindCode: string;
  pttKeybindLabel: string;
  appLanguage: AppLanguage;
  timeFormat: TimeFormat;
  shortcuts: Record<ShortcutActionId, KeybindConfig>;
}

export const VOICE_MODE_STORAGE_KEY = 'mychat_voice_input_mode';
export const NOISE_FILTER_STORAGE_KEY = 'mychat_noise_filter_enabled';
export const NOISE_GATE_SENSITIVITY_KEY = 'mychat_noise_gate_sensitivity';
export const USER_PREFS_STORAGE_KEY = 'mychat_user_preferences_v1';
export const USER_PREFS_CHANGED_EVENT = 'mychat:preferences-changed';

export const DEFAULT_SHORTCUTS: Record<ShortcutActionId, KeybindConfig> = {
  quickJump: {
    code: 'KeyK',
    key: 'k',
    ctrl: true,
    shift: false,
    alt: false,
    label: 'Ctrl + K',
  },
  toggleMute: {
    code: 'KeyM',
    key: 'm',
    ctrl: true,
    shift: false,
    alt: false,
    label: 'Ctrl + M',
  },
  closeModal: {
    code: 'Escape',
    key: 'Escape',
    ctrl: false,
    shift: false,
    alt: false,
    label: 'Esc',
  },
  newLine: {
    code: 'Enter',
    key: 'Enter',
    ctrl: false,
    shift: true,
    alt: false,
    label: 'Shift + Enter',
  },
};

export const DEFAULT_USER_PREFERENCES: MyChatUserPreferences = {
  voiceInputDeviceId: '',
  voiceOutputDeviceId: '',
  voiceInputVolume: 100,
  voiceEchoCancellation: true,
  pttKeybindCode: 'Space',
  pttKeybindLabel: 'Space',
  appLanguage: 'en',
  timeFormat: '12h',
  shortcuts: DEFAULT_SHORTCUTS,
};

function sanitizeShortcut(
  raw: unknown,
  fallback: KeybindConfig
): KeybindConfig {
  if (!raw || typeof raw !== 'object') return fallback;
  const obj = raw as Partial<KeybindConfig>;
  if (typeof obj.code !== 'string' || typeof obj.key !== 'string' || typeof obj.label !== 'string') {
    return fallback;
  }
  return {
    code: obj.code,
    key: obj.key,
    ctrl: Boolean(obj.ctrl),
    shift: Boolean(obj.shift),
    alt: Boolean(obj.alt),
    label: obj.label,
  };
}

export function sanitizePreferences(raw: unknown): MyChatUserPreferences {
  if (!raw || typeof raw !== 'object') return DEFAULT_USER_PREFERENCES;
  const obj = raw as Partial<MyChatUserPreferences>;
  const rawVolume = typeof obj.voiceInputVolume === 'number' ? obj.voiceInputVolume : 100;
  const rawShortcuts = (obj.shortcuts ?? {}) as Record<string, unknown>;

  return {
    voiceInputDeviceId:
      typeof obj.voiceInputDeviceId === 'string' ? obj.voiceInputDeviceId : '',
    voiceOutputDeviceId:
      typeof obj.voiceOutputDeviceId === 'string' ? obj.voiceOutputDeviceId : '',
    voiceInputVolume: Math.max(0, Math.min(200, Math.round(rawVolume))),
    voiceEchoCancellation:
      typeof obj.voiceEchoCancellation === 'boolean' ? obj.voiceEchoCancellation : true,
    pttKeybindCode:
      typeof obj.pttKeybindCode === 'string' && obj.pttKeybindCode.trim()
        ? obj.pttKeybindCode
        : 'Space',
    pttKeybindLabel:
      typeof obj.pttKeybindLabel === 'string' && obj.pttKeybindLabel.trim()
        ? obj.pttKeybindLabel
        : 'Space',
    appLanguage:
      obj.appLanguage === 'bn' || obj.appLanguage === 'hi' ? obj.appLanguage : 'en',
    timeFormat: obj.timeFormat === '24h' ? '24h' : '12h',
    shortcuts: {
      quickJump: sanitizeShortcut(rawShortcuts.quickJump, DEFAULT_SHORTCUTS.quickJump),
      toggleMute: sanitizeShortcut(rawShortcuts.toggleMute, DEFAULT_SHORTCUTS.toggleMute),
      closeModal: sanitizeShortcut(rawShortcuts.closeModal, DEFAULT_SHORTCUTS.closeModal),
      newLine: sanitizeShortcut(rawShortcuts.newLine, DEFAULT_SHORTCUTS.newLine),
    },
  };
}

export function loadUserPreferences(): MyChatUserPreferences {
  if (typeof window === 'undefined') return DEFAULT_USER_PREFERENCES;
  try {
    const raw = window.localStorage.getItem(USER_PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_USER_PREFERENCES;
    return sanitizePreferences(JSON.parse(raw));
  } catch {
    return DEFAULT_USER_PREFERENCES;
  }
}

export function emitPreferencesChanged(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(USER_PREFS_CHANGED_EVENT));
}

let metadataSyncTimer: number | null = null;

export function syncPreferencesToSupabaseMetadata(
  prefs: MyChatUserPreferences,
  extra?: { voiceMode?: VoiceInputMode; noiseFilter?: boolean }
): void {
  if (!supabase || typeof window === 'undefined') return;
  if (metadataSyncTimer !== null) {
    window.clearTimeout(metadataSyncTimer);
  }
  metadataSyncTimer = window.setTimeout(() => {
    metadataSyncTimer = null;
    void supabase?.auth
      .getSession()
      .then(({ data }) => {
        if (!data.session) return;
        return supabase?.auth.updateUser({
          data: {
            mychat_prefs: {
              ...prefs,
              voiceMode: extra?.voiceMode ?? readVoiceInputMode(),
              noiseFilter: extra?.noiseFilter ?? readNoiseFilterEnabled(),
            },
          },
        });
      })
      .catch(() => undefined);
  }, 500);
}

export function saveUserPreferences(
  patch: Partial<MyChatUserPreferences>,
  options?: { syncCloud?: boolean }
): MyChatUserPreferences {
  const current = loadUserPreferences();
  const next = sanitizePreferences({
    ...current,
    ...patch,
    shortcuts: patch.shortcuts
      ? { ...current.shortcuts, ...patch.shortcuts }
      : current.shortcuts,
  });

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(USER_PREFS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
    emitPreferencesChanged();
  }

  if (options?.syncCloud !== false) {
    syncPreferencesToSupabaseMetadata(next);
  }
  return next;
}

export function hydratePreferencesFromUserMetadata(
  metadata: Record<string, unknown> | undefined
): void {
  if (!metadata || typeof window === 'undefined') return;
  const rawCloud = metadata.mychat_prefs;
  if (!rawCloud || typeof rawCloud !== 'object') return;
  try {
    const existingRaw = window.localStorage.getItem(USER_PREFS_STORAGE_KEY);
    if (!existingRaw) {
      const sanitized = sanitizePreferences(rawCloud);
      window.localStorage.setItem(USER_PREFS_STORAGE_KEY, JSON.stringify(sanitized));
    }
    const cloudObj = rawCloud as { voiceMode?: unknown; noiseFilter?: unknown };
    if (
      !window.localStorage.getItem(VOICE_MODE_STORAGE_KEY) &&
      (cloudObj.voiceMode === 'ptt' || cloudObj.voiceMode === 'open')
    ) {
      window.localStorage.setItem(VOICE_MODE_STORAGE_KEY, cloudObj.voiceMode);
    }
    if (
      !window.localStorage.getItem(NOISE_FILTER_STORAGE_KEY) &&
      typeof cloudObj.noiseFilter === 'boolean'
    ) {
      window.localStorage.setItem(NOISE_FILTER_STORAGE_KEY, String(cloudObj.noiseFilter));
    }
    emitPreferencesChanged();
  } catch {
    // Ignore storage errors
  }
}

export function readVoiceInputMode(): VoiceInputMode {
  if (typeof window === 'undefined') return 'open';
  try {
    return window.localStorage.getItem(VOICE_MODE_STORAGE_KEY) === 'ptt' ? 'ptt' : 'open';
  } catch {
    return 'open';
  }
}

export function writeVoiceInputMode(mode: VoiceInputMode): void {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(VOICE_MODE_STORAGE_KEY, mode);
    } catch {
      // Ignore storage errors
    }
    emitPreferencesChanged();
  }
  syncPreferencesToSupabaseMetadata(loadUserPreferences(), { voiceMode: mode });
}

export function readNoiseFilterEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const val = window.localStorage.getItem(NOISE_FILTER_STORAGE_KEY);
    return val === null ? true : val !== 'false';
  } catch {
    return true;
  }
}

export function writeNoiseFilterEnabled(enabled: boolean): void {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(NOISE_FILTER_STORAGE_KEY, String(enabled));
    } catch {
      // Ignore storage errors
    }
    emitPreferencesChanged();
  }
  syncPreferencesToSupabaseMetadata(loadUserPreferences(), { noiseFilter: enabled });
}

export function useUserPreferences(): MyChatUserPreferences {
  const [prefs, setPrefs] = useState<MyChatUserPreferences>(loadUserPreferences);

  useEffect(() => {
    const refresh = () => setPrefs(loadUserPreferences());
    window.addEventListener(USER_PREFS_CHANGED_EVENT, refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener(USER_PREFS_CHANGED_EVENT, refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);

  return prefs;
}

export function formatSingleKeyLabel(e: KeyboardEvent | { key: string; code: string }): {
  code: string;
  label: string;
} {
  const code = e.code || e.key;
  if (code === 'Space' || e.key === ' ') return { code: 'Space', label: 'Space' };
  if (code.startsWith('Key')) return { code, label: code.slice(3).toUpperCase() };
  if (code.startsWith('Digit')) return { code, label: code.slice(5) };
  if (e.key === 'Escape') return { code: 'Escape', label: 'Esc' };
  return { code, label: e.key.length === 1 ? e.key.toUpperCase() : e.key };
}

export function buildShortcutFromEvent(e: KeyboardEvent): KeybindConfig | null {
  if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) {
    return null;
  }
  const parts: string[] = [];
  if (e.ctrlKey || e.metaKey) parts.push('Ctrl');
  if (e.altKey) parts.push('Alt');
  if (e.shiftKey) parts.push('Shift');

  const keyInfo = formatSingleKeyLabel(e);
  parts.push(keyInfo.label);

  return {
    code: keyInfo.code,
    key: e.key.toLowerCase(),
    ctrl: e.ctrlKey || e.metaKey,
    shift: e.shiftKey,
    alt: e.altKey,
    label: parts.join(' + '),
  };
}

export function matchesShortcut(e: KeyboardEvent, binding: KeybindConfig): boolean {
  const ctrlPressed = e.ctrlKey || e.metaKey;
  if (ctrlPressed !== binding.ctrl) return false;
  if (e.shiftKey !== binding.shift) return false;
  if (e.altKey !== binding.alt) return false;

  const eventCode = e.code || '';
  const eventKey = e.key.toLowerCase();
  return eventCode === binding.code || eventKey === binding.key.toLowerCase();
}

export function formatChatTimestampWithPreference(
  rawCreatedAt: string,
  timeFormat: TimeFormat,
  isoTimestamp?: string
): string {
  const hour12 = timeFormat !== '24h';

  if (isoTimestamp) {
    const date = new Date(isoTimestamp);
    if (!Number.isNaN(date.getTime())) {
      const now = new Date();
      const sameDay =
        date.getDate() === now.getDate() &&
        date.getMonth() === now.getMonth() &&
        date.getFullYear() === now.getFullYear();

      const time = date.toLocaleTimeString([], {
        hour: hour12 ? 'numeric' : '2-digit',
        minute: '2-digit',
        hour12,
      });
      if (sameDay) return time;
      return `${date.toLocaleDateString([], { month: 'short', day: 'numeric' })} ${time}`;
    }
  }

  // Fallback parser for pre-formatted strings (e.g. "2:45 PM", "14:45", "Dec 16 2:45 PM")
  const match = rawCreatedAt.match(/^(.*?)(\d{1,2}):(\d{2})(?:\s*([APap][Mm]))?$/);
  if (!match) return rawCreatedAt;

  const prefix = match[1] ?? '';
  let hours = Number(match[2]);
  const minutes = match[3];
  const meridiem = match[4]?.toUpperCase();

  if (Number.isNaN(hours)) return rawCreatedAt;

  if (meridiem) {
    if (meridiem === 'PM' && hours < 12) hours += 12;
    if (meridiem === 'AM' && hours === 12) hours = 0;
  }

  if (!hour12) {
    return `${prefix}${String(hours).padStart(2, '0')}:${minutes}`;
  }

  const nextMeridiem = hours >= 12 ? 'PM' : 'AM';
  const h12 = hours % 12 === 0 ? 12 : hours % 12;
  return `${prefix}${h12}:${minutes} ${nextMeridiem}`;
}
