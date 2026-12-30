import { Capacitor, registerPlugin } from '@capacitor/core';
import type { PluginListenerHandle } from '@capacitor/core';

export type VoiceNotificationAction = 'hangup' | 'mute' | 'deafen';

export interface VoiceCallNotificationOptions {
  channelName: string;
  serverName?: string;
  isMuted?: boolean;
  isDeafened?: boolean;
}

export interface VoiceNotificationUpdateOptions {
  channelName?: string;
  serverName?: string;
  isMuted?: boolean;
  isDeafened?: boolean;
}

export interface VoiceCallPermissionResult {
  notifications: 'granted' | 'denied';
  microphone: 'granted' | 'denied';
}

export interface ScreenCaptureFrameEvent {
  dataUrl: string;
  width: number;
  height: number;
}

export interface VoiceNotificationPlugin {
  requestCallPermissions(): Promise<VoiceCallPermissionResult>;
  startCallNotification(options: VoiceCallNotificationOptions): Promise<void>;
  updateCallState(options: VoiceNotificationUpdateOptions): Promise<void>;
  stopCallNotification(): Promise<void>;
  startScreenShare(): Promise<{ active: boolean }>;
  stopScreenShare(): Promise<{ active: boolean }>;
  addListener(
    eventName: 'voiceNotificationAction',
    listenerFunc: (event: { action: VoiceNotificationAction }) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'screenCaptureFrame',
    listenerFunc: (event: ScreenCaptureFrameEvent) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'screenShareStopped',
    listenerFunc: () => void
  ): Promise<PluginListenerHandle>;
}

const VoiceNotification = registerPlugin<VoiceNotificationPlugin>('VoiceNotification');

export interface AndroidScreenCaptureSession {
  stream: MediaStream;
  stop: () => Promise<void>;
}

export function isAndroidNativeVoiceSupported(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export async function requestAndroidVoicePermissions(): Promise<VoiceCallPermissionResult> {
  if (!isAndroidNativeVoiceSupported()) {
    return { notifications: 'granted', microphone: 'granted' };
  }
  try {
    return await VoiceNotification.requestCallPermissions();
  } catch {
    return { notifications: 'denied', microphone: 'denied' };
  }
}

export async function startAndroidVoiceNotification(
  options: VoiceCallNotificationOptions
): Promise<void> {
  if (!isAndroidNativeVoiceSupported()) return;
  try {
    await VoiceNotification.startCallNotification(options);
  } catch {
    // Safe fallback if native notification cannot start
  }
}

export async function updateAndroidVoiceNotification(
  options: VoiceNotificationUpdateOptions
): Promise<void> {
  if (!isAndroidNativeVoiceSupported()) return;
  try {
    await VoiceNotification.updateCallState(options);
  } catch {
    // Ignore transient update failures
  }
}

export async function stopAndroidVoiceNotification(): Promise<void> {
  if (!isAndroidNativeVoiceSupported()) return;
  try {
    await VoiceNotification.stopCallNotification();
  } catch {
    // Ignore cleanup errors
  }
}

export async function listenAndroidVoiceActions(
  onAction: (action: VoiceNotificationAction) => void
): Promise<PluginListenerHandle | null> {
  if (!isAndroidNativeVoiceSupported()) return null;
  try {
    return await VoiceNotification.addListener('voiceNotificationAction', (event) => {
      if (event?.action) {
        onAction(event.action);
      }
    });
  } catch {
    return null;
  }
}

/**
 * Triggers Android's MediaProjection permission dialog via VoiceNotificationPlugin,
 * renders incoming screen frames onto an offscreen canvas, and returns a live MediaStream
 * that ZEGOCLOUD UIKit can publish just like desktop getDisplayMedia().
 */
export async function startAndroidScreenCaptureSession(
  onSystemStopped?: () => void
): Promise<AndroidScreenCaptureSession> {
  if (!isAndroidNativeVoiceSupported()) {
    throw new Error('Native Android screen capture is only available inside the Android app.');
  }

  let frameHandle: PluginListenerHandle | null = null;
  let stopHandle: PluginListenerHandle | null = null;
  let cleanedUp = false;
  let drawingFrame = false;
  let pendingFrame: ScreenCaptureFrameEvent | null = null;

  const canvas = document.createElement('canvas');
  canvas.width = 540;
  canvas.height = 960;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.fillStyle = '#0d0b16';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#a78bfa';
    ctx.font = 'bold 24px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('MyChat Screen Share', canvas.width / 2, canvas.height / 2);
  }

  const drawFrame = (frame: ScreenCaptureFrameEvent) => {
    if (cleanedUp || !ctx || !frame.dataUrl) return;
    if (drawingFrame) {
      pendingFrame = frame;
      return;
    }
    drawingFrame = true;

    const img = new Image();
    img.onload = () => {
      if (!cleanedUp) {
        if (frame.width > 0 && frame.height > 0) {
          if (canvas.width !== frame.width || canvas.height !== frame.height) {
            canvas.width = frame.width;
            canvas.height = frame.height;
          }
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      }
      drawingFrame = false;
      const queued = pendingFrame;
      pendingFrame = null;
      if (queued && !cleanedUp) {
        drawFrame(queued);
      }
    };
    img.onerror = () => {
      drawingFrame = false;
      pendingFrame = null;
    };
    img.src = frame.dataUrl;
  };

  frameHandle = await VoiceNotification.addListener('screenCaptureFrame', drawFrame);

  const cleanup = async (notifyServiceStop: boolean) => {
    if (cleanedUp) return;
    cleanedUp = true;
    pendingFrame = null;
    if (frameHandle) {
      await frameHandle.remove().catch(() => undefined);
      frameHandle = null;
    }
    if (stopHandle) {
      await stopHandle.remove().catch(() => undefined);
      stopHandle = null;
    }
    if (notifyServiceStop) {
      await VoiceNotification.stopScreenShare().catch(() => undefined);
    }
  };

  stopHandle = await VoiceNotification.addListener('screenShareStopped', () => {
    void cleanup(false).then(() => {
      stream.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // Ignore track stop errors
        }
      });
      onSystemStopped?.();
    });
  });

  try {
    await VoiceNotification.startScreenShare();
  } catch (err) {
    await cleanup(false);
    throw err;
  }

  const stream = canvas.captureStream(12);
  const videoTrack = stream.getVideoTracks()[0];
  if (videoTrack) {
    const originalStop = videoTrack.stop.bind(videoTrack);
    videoTrack.stop = () => {
      originalStop();
      void cleanup(true);
    };
  }

  return {
    stream,
    stop: async () => {
      stream.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // Ignore track stop errors
        }
      });
      await cleanup(true);
    },
  };
}

export async function stopAndroidScreenShare(): Promise<void> {
  if (!isAndroidNativeVoiceSupported()) return;
  try {
    await VoiceNotification.stopScreenShare();
  } catch {
    // Ignore stop errors
  }
}
