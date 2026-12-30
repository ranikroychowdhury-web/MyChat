import { Capacitor } from '@capacitor/core';
import { getServerBotById } from '../data/serverBots';
import { getStickerById, extractStickerId } from '../data/stickers';
import { extractPollId, isBotPollToken } from '../services/pollService';
import { parseBotMessageToken } from './botEngine';
import { playUiTone } from './soundEffects';
import { parseSquadPingMessage } from './squadPing';
import { formatVoiceDuration, parseVoiceMessageToken } from './voiceMessage';

export type NotificationPreferenceMode = 'all' | 'mentions' | 'muted';
export type NotificationPermissionState = 'granted' | 'denied' | 'default' | 'unsupported';

export const IN_APP_ALERTS_STORAGE_KEY = 'mychat_alerts_enabled';
export const IN_APP_ALERT_EVENT = 'mychat-inapp-alert';

export interface InAppAlertPayload {
  id: string;
  title: string;
  body: string;
  channelId?: string | null;
  serverId?: string | null;
  dmThreadId?: string | null;
  url?: string;
}

export interface NotificationPermissionResult {
  state: NotificationPermissionState;
  mode: 'native' | 'in-app' | 'blocked';
  message: string;
}

interface CapacitorNotificationPlugins {
  LocalNotifications?: {
    checkPermissions?: () => Promise<{ display?: string }>;
    requestPermissions?: () => Promise<{ display?: string }>;
    schedule?: (opts: {
      notifications: Array<{
        id: number;
        title: string;
        body: string;
        extra?: Record<string, unknown>;
      }>;
    }) => Promise<unknown>;
  };
  PushNotifications?: {
    checkPermissions?: () => Promise<{ receive?: string }>;
    requestPermissions?: () => Promise<{ receive?: string }>;
    register?: () => Promise<void>;
  };
}

function getCapacitorPlugins(): CapacitorNotificationPlugins {
  try {
    const win = window as unknown as {
      Capacitor?: { Plugins?: CapacitorNotificationPlugins };
    };
    return win.Capacitor?.Plugins ?? {};
  } catch {
    return {};
  }
}

export function isAndroidWebViewEnvironment(): boolean {
  if (typeof window === 'undefined') return false;
  if (Capacitor.isNativePlatform()) return true;
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /; wv\)/i.test(ua) || (/Android/i.test(ua) && /Version\/\d/i.test(ua));
}

export function isInAppAlertsEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(IN_APP_ALERTS_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function enableInAppAlertsFallback(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(IN_APP_ALERTS_STORAGE_KEY, 'true');
  } catch {
    // Ignore storage access errors
  }
}

export function getNotificationMode(userId?: string): NotificationPreferenceMode {
  if (typeof window === 'undefined') return 'all';
  try {
    const raw = localStorage.getItem(`mychat_notif_mode_${userId || 'guest'}`);
    if (raw === 'all' || raw === 'mentions' || raw === 'muted') return raw;
  } catch {
    // Ignore storage access errors
  }
  return 'all';
}

export function setNotificationMode(
  userId: string | undefined,
  mode: NotificationPreferenceMode
): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(`mychat_notif_mode_${userId || 'guest'}`, mode);
  } catch {
    // Ignore storage access errors
  }
}

export function getNotificationPermissionState(): NotificationPermissionState {
  if (typeof window === 'undefined') return 'unsupported';
  if (isInAppAlertsEnabled()) {
    return 'granted';
  }
  if (typeof Notification !== 'undefined') {
    const perm = Notification.permission;
    if (perm === 'granted') return 'granted';
    if (perm === 'denied' && !isAndroidWebViewEnvironment()) return 'denied';
    return 'default';
  }
  return 'default';
}

export async function refreshNativeNotificationPermissionState(): Promise<NotificationPermissionState> {
  if (typeof window === 'undefined') return 'unsupported';

  if (Capacitor.isNativePlatform()) {
    const plugins = getCapacitorPlugins();
    try {
      const res = await plugins.LocalNotifications?.checkPermissions?.();
      if (res?.display === 'granted') return 'granted';
    } catch {
      // Ignore missing LocalNotifications plugin
    }
  }

  return getNotificationPermissionState();
}

export async function requestNotificationPermission(): Promise<NotificationPermissionResult> {
  if (typeof window === 'undefined') {
    return { state: 'unsupported', mode: 'blocked', message: 'Unavailable outside browser.' };
  }

  // 1. Capacitor native LocalNotifications / PushNotifications (Android / iOS wrapper)
  const winCap = (window as unknown as { Capacitor?: unknown }).Capacitor;
  if (winCap || Capacitor.isNativePlatform()) {
    const plugins = getCapacitorPlugins();
    let nativeGranted = false;

    try {
      const localRes = await plugins.LocalNotifications?.requestPermissions?.();
      if (localRes?.display === 'granted') nativeGranted = true;
    } catch {
      // Plugin may not be installed yet
    }

    try {
      const pushRes = await plugins.PushNotifications?.requestPermissions?.();
      if (pushRes?.receive === 'granted') {
        void plugins.PushNotifications?.register?.().catch(() => undefined);
        nativeGranted = true;
      }
    } catch {
      // Plugin may not be installed yet
    }

    if (nativeGranted) {
      enableInAppAlertsFallback();
      return {
        state: 'granted',
        mode: 'native',
        message: 'Native Android notifications enabled!',
      };
    }
  }

  // 2. Standard Web Notification API (Desktop Chrome/Edge/Firefox & Mobile Chrome)
  if (typeof Notification !== 'undefined' && typeof Notification.requestPermission === 'function') {
    try {
      const webPerm = await Notification.requestPermission();
      if (webPerm === 'granted') {
        enableInAppAlertsFallback();
        return {
          state: 'granted',
          mode: 'native',
          message: 'System notifications enabled!',
        };
      }
      if (webPerm === 'denied' && !isAndroidWebViewEnvironment()) {
        // Still allow In-App & Sound Alerts fallback if requested? Keep accurate blocked notice unless WebView:
        enableInAppAlertsFallback();
        return {
          state: 'granted',
          mode: 'in-app',
          message: 'Browser popups blocked — In-App & Sound Alerts enabled!',
        };
      }
    } catch {
      // WebView threw on Notification.requestPermission — fall back cleanly below
    }
  }

  // 3. Android WebView / environments without Web Notification API: enable In-App & Sound Alerts automatically
  enableInAppAlertsFallback();
  return {
    state: 'granted',
    mode: 'in-app',
    message: 'In-App & Sound Alerts enabled!',
  };
}

export async function requestSystemNotificationPermission(): Promise<NotificationPermissionState> {
  const result = await requestNotificationPermission();
  return result.state;
}

export interface SystemNotificationDispatchParams {
  title: string;
  body: string;
  tag?: string;
  channelId?: string;
  serverId?: string;
  dmThreadId?: string;
  silent?: boolean;
  forceInAppToast?: boolean;
}

export async function dispatchSystemNotification(
  params: SystemNotificationDispatchParams
): Promise<boolean> {
  if (typeof window === 'undefined') return false;

  const query = new URLSearchParams();
  if (params.channelId) query.set('channel', params.channelId);
  if (params.serverId) query.set('server', params.serverId);
  if (params.dmThreadId) query.set('dm', params.dmThreadId);
  const url = query.toString() ? `/?${query.toString()}` : '/';

  const extraData: InAppAlertPayload = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: params.title,
    body: params.body,
    channelId: params.channelId ?? null,
    serverId: params.serverId ?? null,
    dmThreadId: params.dmThreadId ?? null,
    url,
  };

  let dispatched = false;

  // Always show sleek floating top-of-screen banner + sound chime when In-App Alerts active or requested
  if (isInAppAlertsEnabled() || params.forceInAppToast) {
    window.dispatchEvent(new CustomEvent(IN_APP_ALERT_EVENT, { detail: extraData }));
    if (!params.silent) {
      playUiTone('mention');
    }
    dispatched = true;
  }

  // 1. Optional Capacitor LocalNotifications plugin
  if (Capacitor.isNativePlatform()) {
    const plugins = getCapacitorPlugins();
    if (plugins.LocalNotifications?.schedule) {
      try {
        await plugins.LocalNotifications.schedule({
          notifications: [
            {
              id: Math.max(1, Math.floor(Date.now() % 2_000_000_000)),
              title: params.title,
              body: params.body,
              extra: extraData as unknown as Record<string, unknown>,
            },
          ],
        });
        return true;
      } catch {
        // Fall through cleanly
      }
    }
  }

  const webPerm =
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported';
  if (webPerm !== 'granted') {
    return dispatched;
  }

  const notificationOptions: NotificationOptions & { vibrate?: number[] } = {
    body: params.body,
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    tag: params.tag || 'mychat-alert',
    vibrate: [200, 100, 200],
    silent: Boolean(params.silent),
    data: extraData,
  };

  // 2. Service Worker registration.showNotification (Android Chrome PWA / desktop)
  if ('serviceWorker' in navigator) {
    try {
      const reg = await Promise.race([
        navigator.serviceWorker.getRegistration(),
        new Promise<undefined>((resolve) => window.setTimeout(() => resolve(undefined), 500)),
      ]);
      if (reg && 'showNotification' in reg) {
        await reg.showNotification(params.title, notificationOptions);
        return true;
      }
    } catch {
      // Fall back to direct Notification constructor
    }
  }

  // 3. Direct desktop/browser Notification API fallback
  if (typeof Notification !== 'undefined') {
    try {
      const n = new Notification(params.title, notificationOptions);
      n.onclick = () => {
        window.focus();
        window.dispatchEvent(
          new CustomEvent('mychat-notification-navigate', { detail: extraData })
        );
        n.close();
      };
      return true;
    } catch {
      return dispatched;
    }
  }

  return dispatched;
}

export function formatRealtimeMessageNotification(params: {
  senderName: string;
  contextLabel: string;
  content: string;
  isDm?: boolean;
}): { title: string; body: string } {
  const { senderName, contextLabel, content, isDm } = params;
  const trimmed = (content ?? '').trim();

  const squad = parseSquadPingMessage(trimmed);
  if (squad) {
    return {
      title: 'Squad Lobby Call 🔥',
      body: `${squad.hostName} started ${squad.voiceChannelName}${squad.note ? ` — ${squad.note}` : ''}`,
    };
  }

  const botMsg = parseBotMessageToken(trimmed);
  if (botMsg) {
    const bot = getServerBotById(botMsg.botId);
    return {
      title: `${bot.displayName} in ${contextLabel}`,
      body: botMsg.body ? `${botMsg.title} — ${botMsg.body}` : botMsg.title,
    };
  }

  if (isBotPollToken(trimmed)) {
    return {
      title: `MyChat Bot Poll in ${contextLabel}`,
      body: `${senderName} posted an interactive poll — tap to vote!`,
    };
  }

  if (extractPollId(trimmed)) {
    return {
      title: isDm ? `${senderName} (DM)` : `${senderName} in ${contextLabel}`,
      body: '📊 Started a new poll',
    };
  }

  const voice = parseVoiceMessageToken(trimmed);
  if (voice) {
    return {
      title: isDm ? `${senderName} (DM)` : `${senderName} in ${contextLabel}`,
      body: `🎤 Voice message (${formatVoiceDuration(voice.durationSec)})`,
    };
  }

  const stickerId = extractStickerId(trimmed);
  if (stickerId) {
    const sticker = getStickerById(stickerId);
    return {
      title: isDm ? `${senderName} (DM)` : `${senderName} in ${contextLabel}`,
      body: `✨ Sent sticker: ${sticker?.label || 'Sticker'}`,
    };
  }

  const cleanBody =
    trimmed.length > 140
      ? `${trimmed.slice(0, 137)}...`
      : trimmed || '📎 Sent an attachment';

  return {
    title: isDm ? `${senderName} (DM)` : `${senderName} in ${contextLabel}`,
    body: cleanBody,
  };
}
