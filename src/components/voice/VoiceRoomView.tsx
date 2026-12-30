import { useCallback, useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import type { PluginListenerHandle } from '@capacitor/core';
import { ZegoUIKitPrebuilt } from '@zegocloud/zego-uikit-prebuilt';
import {
  AlertCircle,
  Bluetooth,
  Check,
  Flame,
  Headphones,
  Loader2,
  Mic,
  MicOff,
  MonitorOff,
  MonitorUp,
  Music,
  Phone,
  PhoneOff,
  Radio,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  SwitchCamera,
  Users,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '../../lib/supabase';
import {
  computeSyncedPositionSec,
  INITIAL_WATCH_PARTY_STATE,
  type WatchPartyState,
} from '../../utils/watchParty';
import {
  getSoundboardItem,
  playSoundboardEffect,
  SOUNDBOARD_COOLDOWN_MS,
  SOUNDBOARD_ITEMS,
  type SoundboardItem,
  type SoundboardSoundId,
} from '../../utils/soundboardAudio';
import { Soundboard } from './Soundboard';
import { WatchPartyPlayer } from './WatchPartyPlayer';
import {
  isAndroidNativeVoiceSupported,
  listenAndroidVoiceActions,
  requestAndroidVoicePermissions,
  startAndroidScreenCaptureSession,
  startAndroidVoiceNotification,
  stopAndroidScreenShare,
  stopAndroidVoiceNotification,
  updateAndroidVoiceNotification,
  type AndroidScreenCaptureSession,
} from '../../plugins/voiceNotification';
import { playUiTone } from '../../utils/soundEffects';
import {
  USER_PREFS_CHANGED_EVENT,
  saveUserPreferences,
  useUserPreferences,
  writeNoiseFilterEnabled,
  writeVoiceInputMode,
} from '../../utils/userPreferences';
import {
  BACK_DISMISS_OVERLAY_EVENT,
  pushBackHistoryGuard,
} from '../../hooks/useAndroidBackButton';
import {
  readStoredVoiceFxMode,
  VOICE_FX_OPTIONS,
  VoiceFxAudioProcessor,
  writeStoredVoiceFxMode,
  type VoiceFxMode,
} from '../../utils/voiceFxProcessor';
import {
  readStoredUserMix,
  VoiceRoomAudioMixer,
  type UserMixPreference,
} from '../../utils/voiceRoomAudioMixer';
import {
  VoiceParticipantMixBar,
  type NetworkTier,
  type VoiceParticipantTelemetry,
} from './VoiceParticipantMixBar';
import { UserAvatar } from '../common/UserAvatar';
import type { UserProfile } from '../../types';

type VoiceInputMode = 'open' | 'ptt';
type GateSensitivity = 'low' | 'medium' | 'high';

const STORAGE_VOICE_MODE_KEY = 'mychat_voice_input_mode';
const STORAGE_NOISE_FILTER_KEY = 'mychat_noise_filter_enabled';
const STORAGE_GATE_SENSITIVITY_KEY = 'mychat_noise_gate_sensitivity';
const STORAGE_SOUNDBOARD_MUTED_KEY = 'mychat_soundboard_muted';

function readStoredSoundboardMuted(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(STORAGE_SOUNDBOARD_MUTED_KEY) === 'true';
  } catch {
    return false;
  }
}

const SENSITIVITY_OPTIONS: Array<{
  id: GateSensitivity;
  label: string;
  threshold: number;
  index: number;
}> = [
  { id: 'low', label: 'Low', threshold: 6, index: 0 },
  { id: 'medium', label: 'Medium', threshold: 14, index: 1 },
  { id: 'high', label: 'High', threshold: 25, index: 2 },
];

function readStoredVoiceMode(): VoiceInputMode {
  if (typeof window === 'undefined') return 'open';
  try {
    return window.localStorage.getItem(STORAGE_VOICE_MODE_KEY) === 'ptt' ? 'ptt' : 'open';
  } catch {
    return 'open';
  }
}

function readStoredNoiseFilter(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const val = window.localStorage.getItem(STORAGE_NOISE_FILTER_KEY);
    return val === null ? true : val !== 'false';
  } catch {
    return true;
  }
}

function readStoredSensitivity(): GateSensitivity {
  if (typeof window === 'undefined') return 'medium';
  try {
    const val = window.localStorage.getItem(STORAGE_GATE_SENSITIVITY_KEY);
    if (val === 'low' || val === 'medium' || val === 'high') return val;
    return 'medium';
  } catch {
    return 'medium';
  }
}

interface VoiceRoomViewProps {
  roomId: string;
  roomType?: 'channel' | 'dm';
  roomTitle: string;
  serverName?: string;
  roomSubtitle?: string;
  currentUser: UserProfile;
  usersById?: Record<string, UserProfile>;
  isSupabaseSession: boolean;
  initialCameraOn?: boolean;
  participantCount?: number;
  isMuted?: boolean;
  isDeafened?: boolean;
  onMuteChange?: (muted: boolean) => void;
  onDeafenChange?: (deafened: boolean) => void;
  onJoinedRoom?: (roomId: string) => void;
  onLeftRoom?: (roomId: string) => void;
  onPingSquad?: () => Promise<void> | void;
  squadCooldownSeconds?: number;
}

interface ZegoCoreScreenBridge {
  createZegoStream: (config: {
    screen?: Record<string, unknown>;
    custom?: { video?: { source: MediaStream } };
  }) => Promise<MediaStream>;
  publishLocalStream: (
    stream: MediaStream,
    streamType: 'main' | 'screensharing',
    extraInfo?: string
  ) => string | false;
  stopPublishingStream: (streamId: string) => void;
  destroyStream: (stream: MediaStream) => void;
}

function isMobileBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
    navigator.userAgent
  );
}

function applyDeafenToContainer(container: HTMLElement | null, deafened: boolean): void {
  if (!container) return;
  const audioEls = container.querySelectorAll<HTMLAudioElement>('audio');
  audioEls.forEach((audioEl) => {
    audioEl.muted = deafened;
    audioEl.volume = deafened ? 0 : 1;
  });

  const videoEls = container.querySelectorAll<HTMLVideoElement>('video');
  videoEls.forEach((videoEl) => {
    // Only adjust volume on video elements so local camera preview stays muted without echo
    videoEl.volume = deafened ? 0 : 1;
  });
}

function isLightRgbColor(colorStr: string): boolean {
  const m = colorStr.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/i);
  if (!m) return false;
  const r = Number(m[1]);
  const g = Number(m[2]);
  const b = Number(m[3]);
  const a = m[4] !== undefined ? Number(m[4]) : 1;
  return a > 0.25 && r > 200 && g > 200 && b > 200;
}

function applyDarkObsidianStageTheme(container: HTMLElement | null): void {
  if (!container || typeof window === 'undefined') return;
  container.style.backgroundColor = '#121218';
  const elements = container.querySelectorAll<HTMLElement>('div, section, aside, main');
  elements.forEach((el) => {
    if (el.closest('button') || el.getAttribute('role') === 'button') return;
    try {
      const style = window.getComputedStyle(el);
      if (isLightRgbColor(style.backgroundColor)) {
        el.style.setProperty('background-color', '#121218', 'important');
        el.style.setProperty('border-color', 'rgba(168, 85, 247, 0.2)', 'important');
      }
      if (style.color) {
        const tm = style.color.match(/^rgb\((\d+),\s*(\d+),\s*(\d+)\)/i);
        if (tm && Number(tm[1]) < 90 && Number(tm[2]) < 90 && Number(tm[3]) < 90) {
          el.style.setProperty('color', '#f4f4f5', 'important');
        }
      }
    } catch {
      // Ignore unmounted computed style errors
    }
  });
}

function applyOutputSinkToContainer(
  container: HTMLElement | null,
  sinkId: string
): void {
  if (!container || !sinkId) return;
  const mediaEls = container.querySelectorAll<
    HTMLMediaElement & { setSinkId?: (id: string) => Promise<void> }
  >('audio, video');
  mediaEls.forEach((el) => {
    if (typeof el.setSinkId === 'function') {
      void el.setSinkId(sinkId).catch(() => undefined);
    }
  });
}

function toggleZegoMicState(
  container: HTMLElement | null,
  zp: ReturnType<typeof ZegoUIKitPrebuilt.create> | null,
  targetMuted: boolean
): void {
  if (container) {
    const desktopMicBtn = container.querySelector<HTMLElement>('#ZegoRoomMicButton');
    const mobileLeaveBtn = container.querySelector<HTMLElement>('#ZegoRoomMobileLeaveButton');
    const mobileMicBtn =
      mobileLeaveBtn?.previousElementSibling instanceof HTMLElement
        ? mobileLeaveBtn.previousElementSibling
        : null;
    const micBtn = desktopMicBtn ?? mobileMicBtn;
    if (micBtn) {
      micBtn.click();
      return;
    }
  }

  // Fallback: directly toggle audio tracks on the local stream
  const localStream = zp?.localStream;
  if (localStream) {
    localStream.getAudioTracks().forEach((track) => {
      track.enabled = !targetMuted;
    });
  }
}

function qualityTierFromRttAndLoss(
  rttMs: number | null,
  lossRate = 0
): NetworkTier {
  if (lossRate >= 0.12 || (rttMs !== null && rttMs > 220)) return 'weak';
  if (lossRate >= 0.04 || (rttMs !== null && rttMs > 95)) return 'fair';
  return 'excellent';
}

function resolveParticipantUserIdFromMediaEl(
  el: HTMLMediaElement,
  remoteUsers: Array<{ userId: string; displayName: string }>,
  coreObj: unknown
): string | null {
  const dataId =
    el.dataset?.userId ||
    el.dataset?.userid ||
    el.closest<HTMLElement>('[data-userid], [data-user-id]')?.dataset?.userid ||
    el.closest<HTMLElement>('[data-user-id]')?.dataset?.userId;
  if (dataId) return dataId;

  const idMatch = el.id?.match(/(?:^|_)([0-9a-f-]{8,}|usr-[a-z0-9-]+)(?:_|$)/i);
  if (idMatch?.[1]) return idMatch[1];

  const srcObj = el.srcObject;
  if (srcObj instanceof MediaStream && coreObj && typeof coreObj === 'object') {
    const core = coreObj as {
      allAudioSourceList?: Array<{ userID?: string; stream?: MediaStream; streamID?: string }>;
      remoteUsers?: Array<{ userID?: string; streamList?: Array<{ media?: MediaStream; streamID?: string }> }>;
    };
    for (const src of core.allAudioSourceList ?? []) {
      if (src?.userID && src.stream && src.stream.id === srcObj.id) {
        return src.userID;
      }
    }
    for (const ru of core.remoteUsers ?? []) {
      for (const st of ru.streamList ?? []) {
        if (ru.userID && st?.media && st.media.id === srcObj.id) {
          return ru.userID;
        }
      }
    }
  }

  if (remoteUsers.length === 1) {
    return remoteUsers[0].userId;
  }

  const tileText = (el.parentElement?.parentElement?.textContent ?? '').toLowerCase();
  if (tileText) {
    const matched = remoteUsers.find(
      (u) => u.displayName && tileText.includes(u.displayName.toLowerCase())
    );
    if (matched) return matched.userId;
  }

  return null;
}

type AudioOutputRoute = 'speaker' | 'earpiece' | 'bluetooth';

export function VoiceRoomView({
  roomId,
  roomType = 'channel',
  roomTitle,
  serverName,
  roomSubtitle = 'Real-time voice, video & screen sharing room',
  currentUser,
  usersById = {},
  isSupabaseSession,
  initialCameraOn = false,
  participantCount = 0,
  isMuted: controlledMuted,
  isDeafened: controlledDeafened,
  onMuteChange,
  onDeafenChange,
  onJoinedRoom,
  onLeftRoom,
  onPingSquad,
  squadCooldownSeconds = 0,
}: VoiceRoomViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const zpRef = useRef<ReturnType<typeof ZegoUIKitPrebuilt.create> | null>(null);
  const joinedRef = useRef(false);
  const zegoMicOpenRef = useRef(true);
  const accessTokenRef = useRef<string | null>(null);

  const activeScreenSessionRef = useRef<AndroidScreenCaptureSession | null>(null);
  const pendingScreenSessionRef = useRef<AndroidScreenCaptureSession | null>(null);
  const customScreenStreamRef = useRef<MediaStream | null>(null);
  const customScreenStreamIdRef = useRef<string | null>(null);

  // Audio processing & PTT refs
  const trackedMicTracksRef = useRef<Set<MediaStreamTrack>>(new Set());
  const voiceFxProcessorRef = useRef<VoiceFxAudioProcessor | null>(null);
  const isProbingPermissionRef = useRef(false);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const analyserSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const analyserTrackIdRef = useRef<string | null>(null);
  const gateOpenRef = useRef(true);
  const lastVoiceAboveThresholdRef = useRef<number>(0);

  const [voiceMode, setVoiceMode] = useState<VoiceInputMode>(readStoredVoiceMode);
  const [voiceFxMode, setVoiceFxMode] = useState<VoiceFxMode>(readStoredVoiceFxMode);
  const [voiceFxOpen, setVoiceFxOpen] = useState(false);
  const voiceFxModeRef = useRef<VoiceFxMode>(voiceFxMode);
  voiceFxModeRef.current = voiceFxMode;
  const [isPttTalking, setIsPttTalking] = useState(false);
  const [noiseFilterEnabled, setNoiseFilterEnabled] = useState<boolean>(readStoredNoiseFilter);
  const [gateSensitivity, setGateSensitivity] = useState<GateSensitivity>(readStoredSensitivity);
  const userPrefs = useUserPreferences();
  const userPrefsRef = useRef(userPrefs);
  userPrefsRef.current = userPrefs;
  const [micLevel, setMicLevel] = useState(0);
  const [isGateActive, setIsGateActive] = useState(false);

  const [localMuted, setLocalMuted] = useState(() => readStoredVoiceMode() === 'ptt');
  const [localDeafened, setLocalDeafened] = useState(false);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [screenShareLoading, setScreenShareLoading] = useState(false);
  const [screenShareError, setScreenShareError] = useState<string | null>(null);
  const [pingingSquad, setPingingSquad] = useState(false);
  const [squadPingedFeedback, setSquadPingedFeedback] = useState(false);

  // Shared YouTube & Music Watch Party state
  const [watchPartyOpen, setWatchPartyOpen] = useState(false);
  const [watchPartyState, setWatchPartyState] = useState<WatchPartyState>(
    INITIAL_WATCH_PARTY_STATE
  );
  const watchPartyStateRef = useRef<WatchPartyState>(watchPartyState);
  watchPartyStateRef.current = watchPartyState;
  const watchPartyChannelRef = useRef<RealtimeChannel | null>(null);

  // Lobby Soundboard state
  const [soundboardOpen, setSoundboardOpen] = useState(false);
  const [soundboardMuted, setSoundboardMuted] = useState<boolean>(readStoredSoundboardMuted);

  const innerOverlayRef = useRef({
    voiceFxOpen: false,
    soundboardOpen: false,
    watchPartyOpen: false,
  });
  innerOverlayRef.current = {
    voiceFxOpen,
    soundboardOpen,
    watchPartyOpen,
  };

  useEffect(() => {
    const onBackDismiss = (e: Event) => {
      const s = innerOverlayRef.current;
      if (s.voiceFxOpen) {
        e.preventDefault();
        setVoiceFxOpen(false);
        return;
      }
      if (s.soundboardOpen) {
        e.preventDefault();
        setSoundboardOpen(false);
        return;
      }
      if (s.watchPartyOpen) {
        e.preventDefault();
        setWatchPartyOpen(false);
      }
    };
    window.addEventListener(BACK_DISMISS_OVERLAY_EVENT, onBackDismiss);
    return () => window.removeEventListener(BACK_DISMISS_OVERLAY_EVENT, onBackDismiss);
  }, []);
  const soundboardMutedRef = useRef(soundboardMuted);
  soundboardMutedRef.current = soundboardMuted;
  const cooldownEndTsRef = useRef<Partial<Record<SoundboardSoundId, number>>>({});
  const [soundboardCooldowns, setSoundboardCooldowns] = useState<
    Partial<Record<SoundboardSoundId, number>>
  >({});
  const [soundboardToast, setSoundboardToast] = useState<{
    id: string;
    text: string;
  } | null>(null);
  const soundboardToastTimerRef = useRef<number | null>(null);

  const isMuted = controlledMuted ?? localMuted;
  const isDeafened = controlledDeafened ?? localDeafened;

  const isMutedRef = useRef(isMuted);
  const isDeafenedRef = useRef(isDeafened);
  const voiceModeRef = useRef(voiceMode);
  const isPttTalkingRef = useRef(isPttTalking);
  const noiseFilterEnabledRef = useRef(noiseFilterEnabled);
  const gateSensitivityRef = useRef(gateSensitivity);

  isMutedRef.current = isMuted;
  isDeafenedRef.current = isDeafened;
  voiceModeRef.current = voiceMode;
  isPttTalkingRef.current = isPttTalking;
  noiseFilterEnabledRef.current = noiseFilterEnabled;
  gateSensitivityRef.current = gateSensitivity;

  const onMuteChangeRef = useRef(onMuteChange);
  const onDeafenChangeRef = useRef(onDeafenChange);
  const onJoinedRoomRef = useRef(onJoinedRoom);
  const onLeftRoomRef = useRef(onLeftRoom);

  const [configError, setConfigError] = useState<string | null>(null);
  const [hasJoinedIntent, setHasJoinedIntent] = useState<boolean>(
    () => roomType === 'dm' || initialCameraOn
  );
  const [joinWithVideo, setJoinWithVideo] = useState<boolean>(initialCameraOn);
  const [isInCall, setIsInCall] = useState(false);

  // Per-user audio mixer, network telemetry, camera flip, and audio output route
  const audioMixerRef = useRef<VoiceRoomAudioMixer | null>(null);
  const [remoteParticipants, setRemoteParticipants] = useState<
    Array<{ userId: string; displayName: string }>
  >([]);
  const remoteParticipantsRef = useRef(remoteParticipants);
  remoteParticipantsRef.current = remoteParticipants;

  const [mixByUserId, setMixByUserId] = useState<Record<string, UserMixPreference>>({});
  const [networkStatsByUserId, setNetworkStatsByUserId] = useState<
    Record<string, { pingMs: number | null; tier: NetworkTier }>
  >({});

  const [isLocalCameraOn, setIsLocalCameraOn] = useState<boolean>(initialCameraOn);
  const [cameraFacing, setCameraFacing] = useState<'user' | 'environment'>('user');
  const cameraFacingRef = useRef<'user' | 'environment'>('user');
  cameraFacingRef.current = cameraFacing;
  const [flippingCamera, setFlippingCamera] = useState(false);

  const [audioOutputRoute, setAudioOutputRoute] = useState<AudioOutputRoute>('speaker');
  const [audioOutputToast, setAudioOutputToast] = useState<string | null>(null);

  useEffect(() => {
    setHasJoinedIntent(roomType === 'dm' || initialCameraOn);
    setJoinWithVideo(initialCameraOn);
    setIsLocalCameraOn(initialCameraOn);
    setRemoteParticipants([]);
  }, [roomId, roomType, initialCameraOn]);

  onMuteChangeRef.current = onMuteChange;
  onDeafenChangeRef.current = onDeafenChange;
  onJoinedRoomRef.current = onJoinedRoom;
  onLeftRoomRef.current = onLeftRoom;

  // Real-time Watch Party queue & playback sync via Supabase Realtime (`watchparty:${roomId}`)
  useEffect(() => {
    setWatchPartyState(INITIAL_WATCH_PARTY_STATE);
    if (!isSupabaseSession || !supabase || !roomId) return;

    const sb = supabase;
    const wpChannel = sb.channel(`watchparty:${roomId}`, {
      config: { presence: { key: currentUser.id } },
    });

    wpChannel
      .on('broadcast', { event: 'sync_state' }, ({ payload }) => {
        const data = payload as {
          senderId?: string;
          requesterId?: string;
          state?: WatchPartyState;
        } | null;
        if (!data?.state || data.senderId === currentUser.id) return;
        if (data.requesterId && data.requesterId !== currentUser.id) return;

        const incoming = data.state;
        const cur = watchPartyStateRef.current;
        if (cur.queue.length === 0 || incoming.updatedAt >= cur.updatedAt) {
          setWatchPartyState(incoming);
        }
      })
      .on('broadcast', { event: 'sync_request' }, ({ payload }) => {
        const data = payload as { requesterId?: string } | null;
        if (!data?.requesterId || data.requesterId === currentUser.id) return;

        const cur = watchPartyStateRef.current;
        if (cur.queue.length === 0) return;

        const syncedSnapshot: WatchPartyState = {
          ...cur,
          playbackTimestamp: computeSyncedPositionSec(cur),
          updatedAt: Date.now(),
        };

        void wpChannel.send({
          type: 'broadcast',
          event: 'sync_state',
          payload: {
            senderId: currentUser.id,
            requesterId: data.requesterId,
            state: syncedSnapshot,
          },
        });
      })
      .on('broadcast', { event: 'soundboard' }, ({ payload }) => {
        const data = payload as {
          type?: string;
          soundId?: string;
          senderId?: string;
          senderName?: string;
        } | null;
        if (!data?.soundId || data.senderId === currentUser.id) return;
        const item = getSoundboardItem(data.soundId);
        if (!item) return;

        if (!soundboardMutedRef.current && !isDeafenedRef.current) {
          playSoundboardEffect(item.id);
        }

        const actor = (data.senderName || 'Squadmate').trim();
        setSoundboardToast({
          id: `${Date.now()}-${item.id}`,
          text: `${actor} played ${item.label} ${item.emoji}`,
        });
        if (soundboardToastTimerRef.current !== null) {
          window.clearTimeout(soundboardToastTimerRef.current);
        }
        soundboardToastTimerRef.current = window.setTimeout(() => {
          setSoundboardToast(null);
          soundboardToastTimerRef.current = null;
        }, 2800);
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          try {
            await wpChannel.track({ userId: currentUser.id });
            await wpChannel.send({
              type: 'broadcast',
              event: 'sync_request',
              payload: { requesterId: currentUser.id },
            });
          } catch {
            // Ignore transient watch-party sync subscribe errors
          }
        }
      });

    watchPartyChannelRef.current = wpChannel;

    return () => {
      watchPartyChannelRef.current = null;
      if (soundboardToastTimerRef.current !== null) {
        window.clearTimeout(soundboardToastTimerRef.current);
        soundboardToastTimerRef.current = null;
      }
      void sb.removeChannel(wpChannel);
    };
  }, [isSupabaseSession, roomId, currentUser.id]);

  // Cooldown ticker for soundboard buttons (3s per button)
  useEffect(() => {
    const hasCooldown = Object.values(soundboardCooldowns).some((sec) => (sec ?? 0) > 0);
    if (!hasCooldown) return;

    const timer = window.setInterval(() => {
      const now = Date.now();
      const next: Partial<Record<SoundboardSoundId, number>> = {};
      for (const item of SOUNDBOARD_ITEMS) {
        const endTs = cooldownEndTsRef.current[item.id] ?? 0;
        const rem = Math.ceil((endTs - now) / 1000);
        if (rem > 0) next[item.id] = rem;
      }
      setSoundboardCooldowns(next);
    }, 250);

    return () => window.clearInterval(timer);
  }, [soundboardCooldowns]);

  const handleToggleSoundboardMute = useCallback(() => {
    const next = !soundboardMutedRef.current;
    soundboardMutedRef.current = next;
    setSoundboardMuted(next);
    try {
      window.localStorage.setItem(STORAGE_SOUNDBOARD_MUTED_KEY, String(next));
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleTriggerSoundboard = useCallback(
    (item: SoundboardItem) => {
      const now = Date.now();
      const endTs = cooldownEndTsRef.current[item.id] ?? 0;
      if (endTs > now) return;

      const nextEnd = now + SOUNDBOARD_COOLDOWN_MS;
      cooldownEndTsRef.current[item.id] = nextEnd;
      setSoundboardCooldowns((prev) => ({ ...prev, [item.id]: 3 }));

      if (!soundboardMutedRef.current && !isDeafenedRef.current) {
        playSoundboardEffect(item.id);
      }

      const senderName = (
        currentUser.displayName ||
        currentUser.username ||
        'Member'
      ).trim();

      setSoundboardToast({
        id: `${now}-${item.id}`,
        text: `${senderName} played ${item.label} ${item.emoji}`,
      });
      if (soundboardToastTimerRef.current !== null) {
        window.clearTimeout(soundboardToastTimerRef.current);
      }
      soundboardToastTimerRef.current = window.setTimeout(() => {
        setSoundboardToast(null);
        soundboardToastTimerRef.current = null;
      }, 2800);

      const ch = watchPartyChannelRef.current;
      if (ch && isSupabaseSession) {
        void ch.send({
          type: 'broadcast',
          event: 'soundboard',
          payload: {
            type: 'soundboard',
            soundId: item.id,
            senderId: currentUser.id,
            senderName,
          },
        });
      }
    },
    [currentUser.displayName, currentUser.id, currentUser.username, isSupabaseSession]
  );

  // Re-request latest Watch Party timestamp when finishing Voice Lobby join
  useEffect(() => {
    if (!isInCall || !watchPartyChannelRef.current) return;
    void watchPartyChannelRef.current.send({
      type: 'broadcast',
      event: 'sync_request',
      payload: { requesterId: currentUser.id },
    });
  }, [isInCall, currentUser.id]);

  const handleBroadcastWatchParty = useCallback(
    (nextState: WatchPartyState) => {
      setWatchPartyState(nextState);
      const ch = watchPartyChannelRef.current;
      if (ch && isSupabaseSession) {
        void ch.send({
          type: 'broadcast',
          event: 'sync_state',
          payload: {
            senderId: currentUser.id,
            state: nextState,
          },
        });
      }
    },
    [currentUser.id, isSupabaseSession]
  );

  const isMobile = isMobileBrowser();
  const isNative = Capacitor.isNativePlatform();
  const isNativeAndroid = isAndroidNativeVoiceSupported();

  const currentThreshold =
    SENSITIVITY_OPTIONS.find((opt) => opt.id === gateSensitivity)?.threshold ?? 14;
  const sensitivityIndex =
    SENSITIVITY_OPTIONS.find((opt) => opt.id === gateSensitivity)?.index ?? 1;

  const collectActiveMicTracks = useCallback((): MediaStreamTrack[] => {
    const result = new Set<MediaStreamTrack>();
    for (const track of trackedMicTracksRef.current) {
      if (track.readyState === 'live') {
        result.add(track);
      } else {
        trackedMicTracksRef.current.delete(track);
      }
    }
    const zegoTracks = zpRef.current?.localStream?.getAudioTracks?.() ?? [];
    for (const track of zegoTracks) {
      if (track.readyState === 'live') {
        result.add(track);
        trackedMicTracksRef.current.add(track);
      }
    }
    return Array.from(result);
  }, []);

  const syncTrackEnabledStates = useCallback(() => {
    const tracks = collectActiveMicTracks();
    const shouldTransmit =
      voiceModeRef.current === 'ptt' ? isPttTalkingRef.current : !isMutedRef.current;
    const gateAllows = !noiseFilterEnabledRef.current || !analyserRef.current || gateOpenRef.current;
    const finalEnabled = shouldTransmit && gateAllows;

    for (const track of tracks) {
      try {
        track.enabled = finalEnabled;
      } catch {
        // Ignore read-only track states
      }
    }
  }, [collectActiveMicTracks]);

  const applyConstraintsToActiveTracks = useCallback(
    async (filterOn: boolean) => {
      const tracks = collectActiveMicTracks();
      for (const track of tracks) {
        if (typeof track.applyConstraints !== 'function') continue;
        try {
          await track.applyConstraints({
            noiseSuppression: filterOn,
            echoCancellation: userPrefsRef.current.voiceEchoCancellation,
            autoGainControl: filterOn,
          });
        } catch {
          // Graceful fallback if WebView / mobile driver rejects dynamic applyConstraints
        }
      }
    },
    [collectActiveMicTracks]
  );

  const attachVoiceAnalyser = useCallback((stream: MediaStream) => {
    if (typeof window === 'undefined') return;
    const audioTracks = stream.getAudioTracks();
    const primaryTrack = audioTracks[0];
    if (!primaryTrack || primaryTrack.readyState !== 'live') return;

    for (const t of audioTracks) {
      trackedMicTracksRef.current.add(t);
    }

    if (analyserTrackIdRef.current === primaryTrack.id && analyserRef.current) {
      return;
    }

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
        audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => undefined);
      }

      if (analyserSourceRef.current) {
        try {
          analyserSourceRef.current.disconnect();
        } catch {
          // Ignore disconnect errors
        }
        analyserSourceRef.current = null;
      }

      // Clone track into an isolated monitor stream so Zego's outgoing WebRTC track isn't disturbed
      const monitorStream = new MediaStream([primaryTrack.clone()]);
      const source = ctx.createMediaStreamSource(monitorStream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.55;
      source.connect(analyser);

      analyserSourceRef.current = source;
      analyserRef.current = analyser;
      analyserTrackIdRef.current = primaryTrack.id;
    } catch {
      // Fallback cleanly if WebView restricts AudioContext
    }
  }, []);

  const syncZegoDesiredMute = useCallback((desiredMuted: boolean) => {
    isMutedRef.current = desiredMuted;
    setLocalMuted(desiredMuted);
    onMuteChangeRef.current?.(desiredMuted);

    if (joinedRef.current && zegoMicOpenRef.current === desiredMuted) {
      zegoMicOpenRef.current = !desiredMuted;
      toggleZegoMicState(containerRef.current, zpRef.current, desiredMuted);
    }
  }, []);

  const startPttHold = useCallback(() => {
    if (voiceModeRef.current !== 'ptt') return;
    if (isPttTalkingRef.current) return;

    isPttTalkingRef.current = true;
    setIsPttTalking(true);
    lastVoiceAboveThresholdRef.current = performance.now();
    gateOpenRef.current = true;

    playUiTone('ptt-on');
    syncZegoDesiredMute(false);
    syncTrackEnabledStates();
  }, [syncTrackEnabledStates, syncZegoDesiredMute]);

  const stopPttHold = useCallback(() => {
    if (!isPttTalkingRef.current) return;

    isPttTalkingRef.current = false;
    setIsPttTalking(false);

    playUiTone('ptt-off');
    syncZegoDesiredMute(true);
    syncTrackEnabledStates();
  }, [syncTrackEnabledStates, syncZegoDesiredMute]);

  const handleSelectVoiceMode = useCallback(
    (nextMode: VoiceInputMode) => {
      setVoiceMode(nextMode);
      voiceModeRef.current = nextMode;
      writeVoiceInputMode(nextMode);

      if (nextMode === 'ptt') {
        isPttTalkingRef.current = false;
        setIsPttTalking(false);
        syncZegoDesiredMute(true);
      } else {
        isPttTalkingRef.current = false;
        setIsPttTalking(false);
        syncZegoDesiredMute(false);
      }
      syncTrackEnabledStates();
    },
    [syncTrackEnabledStates, syncZegoDesiredMute]
  );

  const handleToggleNoiseFilter = useCallback(() => {
    const nextEnabled = !noiseFilterEnabledRef.current;
    setNoiseFilterEnabled(nextEnabled);
    noiseFilterEnabledRef.current = nextEnabled;
    writeNoiseFilterEnabled(nextEnabled);

    if (!nextEnabled) {
      gateOpenRef.current = true;
      setIsGateActive(false);
    }
    void applyConstraintsToActiveTracks(nextEnabled);
    syncTrackEnabledStates();
  }, [applyConstraintsToActiveTracks, syncTrackEnabledStates]);

  const handleChangeSensitivity = useCallback((nextSensitivity: GateSensitivity) => {
    setGateSensitivity(nextSensitivity);
    gateSensitivityRef.current = nextSensitivity;
    try {
      window.localStorage.setItem(STORAGE_GATE_SENSITIVITY_KEY, nextSensitivity);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleSelectVoiceFx = useCallback((nextFx: VoiceFxMode) => {
    setVoiceFxMode(nextFx);
    voiceFxModeRef.current = nextFx;
    writeStoredVoiceFxMode(nextFx);
    voiceFxProcessorRef.current?.setMode(nextFx);
  }, []);

  const handleJoinLobby = useCallback((withVideo: boolean) => {
    setJoinWithVideo(withVideo);
    setHasJoinedIntent(true);
  }, []);

  // Keep VoiceRoomView synced with changes saved in SettingsModal -> Voice & Video tab
  useEffect(() => {
    const syncFromSettings = () => {
      const storedMode = readStoredVoiceMode();
      if (storedMode !== voiceModeRef.current) {
        setVoiceMode(storedMode);
        voiceModeRef.current = storedMode;
        if (storedMode === 'ptt') {
          isPttTalkingRef.current = false;
          setIsPttTalking(false);
          syncZegoDesiredMute(true);
        } else {
          isPttTalkingRef.current = false;
          setIsPttTalking(false);
          syncZegoDesiredMute(false);
        }
      }
      const storedFilter = readStoredNoiseFilter();
      if (storedFilter !== noiseFilterEnabledRef.current) {
        setNoiseFilterEnabled(storedFilter);
        noiseFilterEnabledRef.current = storedFilter;
        if (!storedFilter) {
          gateOpenRef.current = true;
          setIsGateActive(false);
        }
      }
      void applyConstraintsToActiveTracks(storedFilter);
      syncTrackEnabledStates();
      if (userPrefsRef.current.voiceOutputDeviceId) {
        applyOutputSinkToContainer(
          containerRef.current,
          userPrefsRef.current.voiceOutputDeviceId
        );
      }
    };

    window.addEventListener(USER_PREFS_CHANGED_EVENT, syncFromSettings);
    return () => {
      window.removeEventListener(USER_PREFS_CHANGED_EVENT, syncFromSettings);
    };
  }, [applyConstraintsToActiveTracks, syncTrackEnabledStates, syncZegoDesiredMute]);

  // Desktop Push-to-Talk keybind listener (ignored while typing inside inputs/textareas)
  useEffect(() => {
    if (voiceMode !== 'ptt' || !isInCall) return;

    const pttCode = userPrefs.pttKeybindCode || 'Space';
    const isEditableElement = (target: EventTarget | null): boolean => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
      return target.isContentEditable;
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code !== pttCode || e.repeat) return;
      if (isEditableElement(e.target) || isEditableElement(document.activeElement)) return;
      e.preventDefault();
      startPttHold();
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code !== pttCode) return;
      if (isPttTalkingRef.current) {
        e.preventDefault();
        stopPttHold();
      }
    };

    const handleBlur = () => {
      stopPttHold();
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
    };
  }, [voiceMode, isInCall, userPrefs.pttKeybindCode, startPttHold, stopPttHold]);

  // Global pointer/touch release guard so sliding a thumb off the PTT button never leaves mic stuck
  useEffect(() => {
    if (!isPttTalking) return;
    window.addEventListener('pointerup', stopPttHold);
    window.addEventListener('pointercancel', stopPttHold);
    window.addEventListener('touchend', stopPttHold);
    window.addEventListener('touchcancel', stopPttHold);
    return () => {
      window.removeEventListener('pointerup', stopPttHold);
      window.removeEventListener('pointercancel', stopPttHold);
      window.removeEventListener('touchend', stopPttHold);
      window.removeEventListener('touchcancel', stopPttHold);
    };
  }, [isPttTalking, stopPttHold]);

  // Web Audio AnalyserNode level meter + Noise Gate threshold loop
  useEffect(() => {
    if (!isInCall) {
      setMicLevel(0);
      setIsGateActive(false);
      return;
    }

    const buffer = new Uint8Array(128);
    const interval = window.setInterval(() => {
      const zegoStream = zpRef.current?.localStream;
      if (zegoStream && !analyserRef.current) {
        attachVoiceAnalyser(zegoStream);
      }

      const analyser = analyserRef.current;
      const isEffectivelyMuted =
        voiceModeRef.current === 'ptt' ? !isPttTalkingRef.current : isMutedRef.current;

      if (!analyser || isEffectivelyMuted) {
        setMicLevel(0);
        setIsGateActive(false);
        gateOpenRef.current = !isEffectivelyMuted;
        syncTrackEnabledStates();
        return;
      }

      try {
        analyser.getByteTimeDomainData(buffer);
        let sumSq = 0;
        for (let i = 0; i < buffer.length; i++) {
          const norm = (buffer[i] - 128) / 128;
          sumSq += norm * norm;
        }
        const rms = Math.sqrt(sumSq / buffer.length);
        const scaledLevel = Math.min(100, Math.round(rms * 320));
        setMicLevel(scaledLevel);

        if (!noiseFilterEnabledRef.current) {
          gateOpenRef.current = true;
          setIsGateActive(false);
          syncTrackEnabledStates();
          return;
        }

        const threshold =
          SENSITIVITY_OPTIONS.find((opt) => opt.id === gateSensitivityRef.current)?.threshold ??
          14;
        const now = performance.now();

        if (scaledLevel >= threshold) {
          lastVoiceAboveThresholdRef.current = now;
          gateOpenRef.current = true;
          setIsGateActive(false);
        } else if (now - lastVoiceAboveThresholdRef.current > 340) {
          gateOpenRef.current = false;
          setIsGateActive(true);
        }

        syncTrackEnabledStates();
      } catch {
        gateOpenRef.current = true;
        setIsGateActive(false);
        syncTrackEnabledStates();
      }
    }, 65);

    return () => {
      window.clearInterval(interval);
    };
  }, [isInCall, attachVoiceAnalyser, syncTrackEnabledStates]);

  // Intercept getUserMedia({ audio: ... }) while VoiceRoomView is mounted so ZEGOCLOUD
  // inherits WebRTC noiseSuppression/echoCancellation/autoGainControl and our AnalyserNode monitors it
  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) return;
    const mediaDevices = navigator.mediaDevices;
    const originalGetUserMedia = mediaDevices.getUserMedia.bind(mediaDevices);

    const wrappedGetUserMedia = async (
      constraints?: MediaStreamConstraints
    ): Promise<MediaStream> => {
      let nextConstraints = constraints;
      if (constraints) {
        const nextAudio = constraints.audio
          ? (() => {
              const filterOn = noiseFilterEnabledRef.current;
              const preferredInputId = userPrefsRef.current.voiceInputDeviceId;
              const baseAudio =
                typeof constraints.audio === 'object' ? { ...constraints.audio } : {};
              return {
                ...baseAudio,
                ...(preferredInputId && !baseAudio.deviceId
                  ? { deviceId: { ideal: preferredInputId } }
                  : {}),
                noiseSuppression: filterOn,
                echoCancellation: userPrefsRef.current.voiceEchoCancellation,
                autoGainControl: filterOn,
              };
            })()
          : constraints.audio;

        const nextVideo =
          constraints.video && typeof constraints.video === 'object' && !constraints.video.deviceId
            ? {
                ...constraints.video,
                facingMode: constraints.video.facingMode ?? cameraFacingRef.current,
              }
            : constraints.video === true
              ? { facingMode: cameraFacingRef.current }
              : constraints.video;

        nextConstraints = {
          ...constraints,
          audio: nextAudio,
          video: nextVideo,
        };
      }

      let rawStream: MediaStream;
      try {
        rawStream = await originalGetUserMedia(nextConstraints);
      } catch {
        // Fallback to unmodified constraints if strict audio constraints fail on a device
        rawStream = await originalGetUserMedia(constraints);
      }

      if (
        constraints?.audio &&
        rawStream.getAudioTracks().length > 0 &&
        !isProbingPermissionRef.current
      ) {
        attachVoiceAnalyser(rawStream);
        if (!voiceFxProcessorRef.current) {
          voiceFxProcessorRef.current = new VoiceFxAudioProcessor(voiceFxModeRef.current);
        } else {
          voiceFxProcessorRef.current.setMode(voiceFxModeRef.current);
        }
        const processedStream = voiceFxProcessorRef.current.attachMicrophoneStream(rawStream);
        for (const t of processedStream.getAudioTracks()) {
          trackedMicTracksRef.current.add(t);
        }
        syncTrackEnabledStates();
        return processedStream;
      }
      return rawStream;
    };

    try {
      mediaDevices.getUserMedia = wrappedGetUserMedia;
    } catch {
      try {
        Object.defineProperty(mediaDevices, 'getUserMedia', {
          configurable: true,
          writable: true,
          value: wrappedGetUserMedia,
        });
      } catch {
        // Leave original getUserMedia untouched if non-configurable
      }
    }

    return () => {
      try {
        mediaDevices.getUserMedia = originalGetUserMedia;
      } catch {
        // Ignore restore errors
      }
    };
  }, [attachVoiceAnalyser, syncTrackEnabledStates]);

  const stopPublishedAndroidScreenShare = useCallback(async () => {
    const core = ZegoUIKitPrebuilt.core as unknown as ZegoCoreScreenBridge | undefined;
    if (core && customScreenStreamIdRef.current) {
      try {
        core.stopPublishingStream(customScreenStreamIdRef.current);
      } catch {
        // Ignore stopPublishing errors
      }
      customScreenStreamIdRef.current = null;
    }

    if (core && customScreenStreamRef.current) {
      try {
        core.destroyStream(customScreenStreamRef.current);
      } catch {
        // Ignore destroyStream errors
      }
      customScreenStreamRef.current = null;
    }

    pendingScreenSessionRef.current = null;
    if (activeScreenSessionRef.current) {
      try {
        await activeScreenSessionRef.current.stop();
      } catch {
        // Ignore stop errors
      }
      activeScreenSessionRef.current = null;
    } else if (isNativeAndroid) {
      await stopAndroidScreenShare();
    }

    setIsScreenSharing(false);
    if (isSupabaseSession && supabase && currentUser.id) {
      void supabase
        .from('voice_participants')
        .update({ screen_sharing: false })
        .eq('room_id', roomId)
        .eq('user_id', currentUser.id);
    }
  }, [currentUser.id, isNativeAndroid, isSupabaseSession, roomId]);

  const handleUserMixChange = useCallback(
    (targetUserId: string, nextMix: UserMixPreference) => {
      setMixByUserId((prev) => ({ ...prev, [targetUserId]: nextMix }));
      if (!audioMixerRef.current) {
        audioMixerRef.current = new VoiceRoomAudioMixer();
      }
      audioMixerRef.current.setUserMix(targetUserId, nextMix);
    },
    []
  );

  const handleFlipCamera = useCallback(async () => {
    if (!isInCall || !isLocalCameraOn || flippingCamera) return;
    setFlippingCamera(true);
    const nextFacing: 'user' | 'environment' =
      cameraFacingRef.current === 'user' ? 'environment' : 'user';
    setCameraFacing(nextFacing);
    cameraFacingRef.current = nextFacing;

    try {
      const core = ZegoUIKitPrebuilt.core as unknown as {
        useCameraDevice?: (deviceId: string) => Promise<void> | void;
      } | null;

      let switchedViaDevice = false;
      if (
        typeof navigator !== 'undefined' &&
        navigator.mediaDevices?.enumerateDevices
      ) {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const videoInputs = devices.filter((d) => d.kind === 'videoinput');
        if (videoInputs.length > 1) {
          const wantBack = nextFacing === 'environment';
          const targetCam =
            videoInputs.find((d) =>
              wantBack
                ? /back|rear|environment/i.test(d.label)
                : /front|user|selfie|face/i.test(d.label)
            ) ?? videoInputs[wantBack ? videoInputs.length - 1 : 0];

          if (targetCam?.deviceId && typeof core?.useCameraDevice === 'function') {
            await core.useCameraDevice(targetCam.deviceId);
            switchedViaDevice = true;
          }
        }
      }

      if (
        !switchedViaDevice &&
        typeof navigator !== 'undefined' &&
        navigator.mediaDevices?.getUserMedia &&
        zpRef.current?.localStream
      ) {
        const localStream = zpRef.current.localStream;
        const oldVideoTracks = localStream.getVideoTracks();
        oldVideoTracks.forEach((t) => {
          try {
            t.stop();
          } catch {
            // Ignore track stop errors
          }
        });

        let nextStream: MediaStream | null = null;
        try {
          nextStream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { exact: nextFacing } },
            audio: false,
          });
        } catch {
          nextStream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: nextFacing },
            audio: false,
          });
        }

        const nextTrack = nextStream.getVideoTracks()[0];
        if (nextTrack) {
          oldVideoTracks.forEach((oldTrack) => {
            try {
              localStream.removeTrack(oldTrack);
            } catch {
              // Ignore removeTrack errors
            }
          });
          localStream.addTrack(nextTrack);

          const zpExpress = zpRef.current.express as unknown as {
            replaceTrack?: (
              localStream: MediaStream,
              mediaTrack: MediaStreamTrack
            ) => Promise<void>;
          } | null;
          if (typeof zpExpress?.replaceTrack === 'function') {
            await zpExpress.replaceTrack(localStream, nextTrack).catch(() => undefined);
          }

          const container = containerRef.current;
          if (container) {
            container.querySelectorAll<HTMLVideoElement>('video').forEach((v) => {
              if (v.srcObject === localStream || v.muted) {
                v.srcObject = localStream;
                void v.play().catch(() => undefined);
              }
            });
          }
        }
      }
    } catch {
      // Keep UI responsive even if single-camera hardware cannot flip
    } finally {
      setFlippingCamera(false);
    }
  }, [flippingCamera, isInCall, isLocalCameraOn]);

  const handleCycleAudioOutput = useCallback(async () => {
    const order: AudioOutputRoute[] = ['speaker', 'earpiece', 'bluetooth'];
    const nextRoute = order[(order.indexOf(audioOutputRoute) + 1) % order.length];
    setAudioOutputRoute(nextRoute);

    let appliedLabel =
      nextRoute === 'speaker'
        ? 'Speaker'
        : nextRoute === 'earpiece'
          ? 'Earpiece'
          : 'Bluetooth';

    try {
      if (typeof navigator !== 'undefined' && navigator.mediaDevices?.enumerateDevices) {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const outputs = devices.filter((d) => d.kind === 'audiooutput');
        if (outputs.length > 0) {
          const matched =
            outputs.find((d) => {
              if (nextRoute === 'bluetooth') {
                return /bluetooth|headset|buds|airpods|earbuds|wireless/i.test(d.label);
              }
              if (nextRoute === 'earpiece') {
                return /earpiece|phone|receiver|handset/i.test(d.label);
              }
              return /speaker|default/i.test(d.label);
            }) ?? outputs[order.indexOf(nextRoute) % outputs.length];

          if (matched?.deviceId) {
            applyOutputSinkToContainer(containerRef.current, matched.deviceId);
            await audioMixerRef.current?.setOutputSinkId(matched.deviceId);
            saveUserPreferences({ voiceOutputDeviceId: matched.deviceId });
            if (matched.label) {
              appliedLabel =
                nextRoute === 'bluetooth'
                  ? 'Bluetooth'
                  : nextRoute === 'earpiece'
                    ? 'Earpiece'
                    : 'Speaker';
            }
          }
        }
      }
    } catch {
      // Graceful fallback on browsers/Android WebViews restricting enumerateDevices/setSinkId
    }

    setAudioOutputToast(`Audio Output: ${appliedLabel}`);
    window.setTimeout(() => {
      setAudioOutputToast((prev) =>
        prev === `Audio Output: ${appliedLabel}` ? null : prev
      );
    }, 2000);
  }, [audioOutputRoute]);

  const handleLeaveLobby = useCallback(() => {
    void stopPublishedAndroidScreenShare();
    if (zpRef.current) {
      try {
        zpRef.current.hangUp();
      } catch {
        // Ignore hangUp errors
      }
      try {
        zpRef.current.destroy();
      } catch {
        // Ignore destroy errors
      }
      zpRef.current = null;
    }
    voiceFxProcessorRef.current?.dispose();
    voiceFxProcessorRef.current = null;
    audioMixerRef.current?.dispose();
    audioMixerRef.current = null;
    joinedRef.current = false;
    setIsInCall(false);
    setIsLocalCameraOn(false);
    setIsScreenSharing(false);
    setRemoteParticipants([]);
    isPttTalkingRef.current = false;
    setIsPttTalking(false);
    setHasJoinedIntent(false);
    onLeftRoomRef.current?.(roomId);
    if (isNative) {
      void stopAndroidVoiceNotification();
    }
    if (isSupabaseSession && supabase && currentUser.id) {
      void supabase
        .from('voice_participants')
        .delete()
        .eq('room_id', roomId)
        .eq('user_id', currentUser.id);
    }
  }, [
    currentUser.id,
    isNative,
    isSupabaseSession,
    roomId,
    stopPublishedAndroidScreenShare,
  ]);

  const handleToggleNativeScreenShare = useCallback(async () => {
    if (!isNativeAndroid || !joinedRef.current) return;
    setScreenShareError(null);

    if (isScreenSharing) {
      const zegoScreenBtn = containerRef.current?.querySelector<HTMLElement>(
        '#ZegoRoomScreenSharingButton, #ZegoRoomScreenButton'
      );
      if (zegoScreenBtn && !customScreenStreamIdRef.current) {
        zegoScreenBtn.click();
        return;
      }
      await stopPublishedAndroidScreenShare();
      return;
    }

    const zegoScreenBtn = containerRef.current?.querySelector<HTMLElement>(
      '#ZegoRoomScreenButton, #ZegoRoomScreenSharingButton'
    );
    if (zegoScreenBtn) {
      zegoScreenBtn.click();
      return;
    }

    const core = ZegoUIKitPrebuilt.core as unknown as ZegoCoreScreenBridge | undefined;
    if (!core) {
      setScreenShareError('Voice engine is not ready for screen sharing yet.');
      return;
    }

    setScreenShareLoading(true);
    try {
      const session = await startAndroidScreenCaptureSession(() => {
        void stopPublishedAndroidScreenShare();
      });
      activeScreenSessionRef.current = session;
      pendingScreenSessionRef.current = session;

      const streamToPublish =
        typeof core.createZegoStream === 'function'
          ? await core.createZegoStream({
              screen: { quality: 2, frameRate: 12, videoBitrate: 1500 },
            })
          : session.stream;

      pendingScreenSessionRef.current = null;
      customScreenStreamRef.current = streamToPublish;

      const extraInfo = JSON.stringify({
        isCameraOn: true,
        isMicrophoneOn: true,
        hasVideo: true,
        hasAudio: false,
      });
      const publishedId = core.publishLocalStream(
        streamToPublish,
        'screensharing',
        extraInfo
      );

      if (!publishedId) {
        await stopPublishedAndroidScreenShare();
        setScreenShareError('Failed to publish screen share stream to ZEGOCLOUD.');
        return;
      }

      customScreenStreamIdRef.current = publishedId;
      setIsScreenSharing(true);

      if (isSupabaseSession && supabase && currentUser.id) {
        void supabase
          .from('voice_participants')
          .update({ screen_sharing: true })
          .eq('room_id', roomId)
          .eq('user_id', currentUser.id);
      }
    } catch (err) {
      await stopPublishedAndroidScreenShare();
      const message =
        err instanceof Error ? err.message : 'Screen sharing permission was cancelled.';
      setScreenShareError(message);
    } finally {
      setScreenShareLoading(false);
    }
  }, [
    currentUser.id,
    isNativeAndroid,
    isScreenSharing,
    isSupabaseSession,
    roomId,
    stopPublishedAndroidScreenShare,
  ]);

  // On native Android, shim navigator.mediaDevices.getDisplayMedia so clicking ZEGOCLOUD's
  // screen share button seamlessly invokes VoiceNotificationPlugin.startScreenShare()
  useEffect(() => {
    if (!isNativeAndroid || typeof navigator === 'undefined') return;
    const mediaDevices = navigator.mediaDevices as
      | (MediaDevices & { getDisplayMedia?: (constraints?: DisplayMediaStreamOptions) => Promise<MediaStream> })
      | undefined;
    if (!mediaDevices) return;

    const originalGetDisplayMedia = mediaDevices.getDisplayMedia?.bind(mediaDevices);
    const nativeGetDisplayMedia = async (): Promise<MediaStream> => {
      setScreenShareError(null);
      if (pendingScreenSessionRef.current) {
        const preCaptured = pendingScreenSessionRef.current;
        pendingScreenSessionRef.current = null;
        return preCaptured.stream;
      }
      const session = await startAndroidScreenCaptureSession(() => {
        void stopPublishedAndroidScreenShare();
      });
      activeScreenSessionRef.current = session;
      return session.stream;
    };

    try {
      mediaDevices.getDisplayMedia = nativeGetDisplayMedia;
    } catch {
      Object.defineProperty(mediaDevices, 'getDisplayMedia', {
        configurable: true,
        writable: true,
        value: nativeGetDisplayMedia,
      });
    }

    return () => {
      try {
        if (originalGetDisplayMedia) {
          mediaDevices.getDisplayMedia = originalGetDisplayMedia;
        } else {
          delete (mediaDevices as { getDisplayMedia?: unknown }).getDisplayMedia;
        }
      } catch {
        // Ignore restore errors on immutable MediaDevices prototypes
      }
    };
  }, [isNativeAndroid, stopPublishedAndroidScreenShare]);

  useEffect(() => {
    if (!isSupabaseSession || !supabase) {
      accessTokenRef.current = null;
      return;
    }
    void supabase.auth.getSession().then(({ data }) => {
      accessTokenRef.current = data.session?.access_token ?? null;
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      accessTokenRef.current = session?.access_token ?? null;
    });
    return () => {
      sub.subscription.unsubscribe();
    };
  }, [isSupabaseSession]);

  // Listen for native Android notification action buttons ("Hang up", "Mute", "Deafen")
  useEffect(() => {
    if (!isNative) return;
    let handle: PluginListenerHandle | null = null;
    let disposed = false;

    void listenAndroidVoiceActions((action) => {
      if (action === 'hangup') {
        void stopPublishedAndroidScreenShare();
        const zp = zpRef.current;
        if (zp) {
          try {
            zp.hangUp();
          } catch {
            // Ignore hangUp errors
          }
        }
        if (joinedRef.current) {
          joinedRef.current = false;
          setIsInCall(false);
          onLeftRoomRef.current?.(roomId);
        }
        void stopAndroidVoiceNotification();
        return;
      }

      if (action === 'mute') {
        const nextMuted = !isMutedRef.current;
        isMutedRef.current = nextMuted;
        setLocalMuted(nextMuted);
        onMuteChangeRef.current?.(nextMuted);
        if (joinedRef.current && zegoMicOpenRef.current === nextMuted) {
          zegoMicOpenRef.current = !nextMuted;
          toggleZegoMicState(containerRef.current, zpRef.current, nextMuted);
        }
        syncTrackEnabledStates();
        void updateAndroidVoiceNotification({
          channelName: roomTitle,
          serverName,
          isMuted: nextMuted,
          isDeafened: isDeafenedRef.current,
        });
        return;
      }

      if (action === 'deafen') {
        const nextDeafened = !isDeafenedRef.current;
        isDeafenedRef.current = nextDeafened;
        setLocalDeafened(nextDeafened);
        onDeafenChangeRef.current?.(nextDeafened);
        applyDeafenToContainer(containerRef.current, nextDeafened);
        void updateAndroidVoiceNotification({
          channelName: roomTitle,
          serverName,
          isMuted: isMutedRef.current,
          isDeafened: nextDeafened,
        });
      }
    }).then((listener) => {
      if (disposed) {
        void listener?.remove();
      } else {
        handle = listener;
      }
    });

    return () => {
      disposed = true;
      if (handle) {
        void handle.remove();
      }
    };
  }, [isNative, roomId, roomTitle, serverName, stopPublishedAndroidScreenShare, syncTrackEnabledStates]);

  // Sync mute state changes from sidebar / React state -> ZEGOCLOUD, DB & Android notification
  useEffect(() => {
    if (!isInCall || !joinedRef.current) return;

    if (zegoMicOpenRef.current === isMuted) {
      zegoMicOpenRef.current = !isMuted;
      toggleZegoMicState(containerRef.current, zpRef.current, isMuted);
    }
    syncTrackEnabledStates();

    if (isSupabaseSession && supabase && currentUser.id) {
      void supabase
        .from('voice_participants')
        .update({ muted: isMuted })
        .eq('room_id', roomId)
        .eq('user_id', currentUser.id);
    }

    if (isNative) {
      void updateAndroidVoiceNotification({
        channelName: roomTitle,
        serverName,
        isMuted,
        isDeafened,
      });
    }
  }, [
    isInCall,
    isMuted,
    isDeafened,
    isNative,
    isSupabaseSession,
    roomId,
    roomTitle,
    serverName,
    currentUser.id,
    syncTrackEnabledStates,
  ]);

  // Sync deafen state -> Web Audio mixer, remote audio elements, DB & Android notification
  useEffect(() => {
    if (!isInCall) return;
    const containerEl = containerRef.current;
    audioMixerRef.current?.setDeafened(isDeafened);
    applyDeafenToContainer(containerEl, isDeafened);

    if (isSupabaseSession && supabase && currentUser.id) {
      void supabase
        .from('voice_participants')
        .update({ deafened: isDeafened })
        .eq('room_id', roomId)
        .eq('user_id', currentUser.id);
    }

    if (isNative) {
      void updateAndroidVoiceNotification({
        channelName: roomTitle,
        serverName,
        isMuted: isMutedRef.current,
        isDeafened,
      });
    }

    if (!containerEl || !isDeafened) return;
    const observer = new MutationObserver(() => {
      applyDeafenToContainer(containerEl, true);
    });
    observer.observe(containerEl, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
    };
  }, [
    isInCall,
    isDeafened,
    isNative,
    isSupabaseSession,
    roomId,
    roomTitle,
    serverName,
    currentUser.id,
  ]);

  // Route remote participant audio elements through Web Audio GainNode mixer + subscribe to live network quality / ping
  useEffect(() => {
    if (!isInCall) {
      setNetworkStatsByUserId({});
      return;
    }

    if (!audioMixerRef.current) {
      audioMixerRef.current = new VoiceRoomAudioMixer();
    }
    const mixer = audioMixerRef.current;
    mixer.setDeafened(isDeafenedRef.current);

    const syncRemoteAudioRouting = () => {
      const containerEl = containerRef.current;
      if (!containerEl) return;
      const coreObj = ZegoUIKitPrebuilt.core as unknown;
      const localStream = zpRef.current?.localStream;
      const mediaEls = containerEl.querySelectorAll<HTMLMediaElement>('audio, video');
      mediaEls.forEach((el) => {
        if (localStream && el.srcObject === localStream) return;
        const resolvedId = resolveParticipantUserIdFromMediaEl(
          el,
          remoteParticipantsRef.current,
          coreObj
        );
        if (resolvedId && resolvedId !== currentUser.id) {
          mixer.attachRemoteMediaElement(el, resolvedId);
        }
      });
    };

    syncRemoteAudioRouting();
    const audioScanInterval = window.setInterval(syncRemoteAudioRouting, 800);

    // Subscribe to Zego core playQualityUpdate & publishQualityUpdate (real RTT ping ms + packet loss)
    const coreEvents = (
      ZegoUIKitPrebuilt.core as unknown as {
        eventManager?: {
          on?: (event: string, cb: (...args: unknown[]) => void) => void;
          off?: (event: string, cb: (...args: unknown[]) => void) => void;
        };
      } | null
    )?.eventManager;

    const onPlayQuality = (remoteUidRaw: unknown, statsRaw: unknown) => {
      if (typeof remoteUidRaw !== 'string' || !remoteUidRaw) return;
      const stats = (statsRaw ?? {}) as {
        peerToPeerDelay?: number;
        audioRecvDelay?: number;
        peerToPeerPacketLostRate?: number;
        audioLostRate?: number;
      };
      const delay =
        typeof stats.peerToPeerDelay === 'number' && stats.peerToPeerDelay > 0
          ? Math.round(stats.peerToPeerDelay)
          : typeof stats.audioRecvDelay === 'number' && stats.audioRecvDelay > 0
            ? Math.round(stats.audioRecvDelay)
            : null;
      const loss =
        typeof stats.peerToPeerPacketLostRate === 'number'
          ? stats.peerToPeerPacketLostRate
          : typeof stats.audioLostRate === 'number'
            ? stats.audioLostRate
            : 0;
      const tier = qualityTierFromRttAndLoss(delay, loss);
      setNetworkStatsByUserId((prev) => ({
        ...prev,
        [remoteUidRaw]: { pingMs: delay, tier },
      }));
    };

    const onPublishQuality = (uidRaw: unknown, statsRaw: unknown) => {
      const targetUid = typeof uidRaw === 'string' && uidRaw ? uidRaw : currentUser.id;
      const stats = (statsRaw ?? {}) as {
        peerToPeerDelay?: number;
        audioSendDelay?: number;
        audioLostRate?: number;
      };
      const delay =
        typeof stats.peerToPeerDelay === 'number' && stats.peerToPeerDelay > 0
          ? Math.round(stats.peerToPeerDelay)
          : typeof stats.audioSendDelay === 'number' && stats.audioSendDelay > 0
            ? Math.round(stats.audioSendDelay)
            : null;
      const loss = typeof stats.audioLostRate === 'number' ? stats.audioLostRate : 0;
      const tier = qualityTierFromRttAndLoss(delay, loss);
      setNetworkStatsByUserId((prev) => ({
        ...prev,
        [targetUid]: { pingMs: delay, tier },
      }));
    };

    coreEvents?.on?.('playQualityUpdate', onPlayQuality);
    coreEvents?.on?.('publishQualityUpdate', onPublishQuality);

    // Measure live navigator / Realtime heartbeat RTT for local user if Zego publish delay is 0/unavailable
    const measureLocalPing = () => {
      const navConn = (
        navigator as unknown as { connection?: { rtt?: number } }
      ).connection;
      const navRtt =
        typeof navConn?.rtt === 'number' && navConn.rtt > 0 ? Math.round(navConn.rtt) : null;
      setNetworkStatsByUserId((prev) => {
        const existing = prev[currentUser.id];
        if (existing?.pingMs !== null && existing?.pingMs !== undefined) return prev;
        const ping = navRtt ?? 32;
        return {
          ...prev,
          [currentUser.id]: {
            pingMs: ping,
            tier: qualityTierFromRttAndLoss(ping, 0),
          },
        };
      });
    };
    measureLocalPing();
    const pingTimer = window.setInterval(measureLocalPing, 4000);

    return () => {
      window.clearInterval(audioScanInterval);
      window.clearInterval(pingTimer);
      coreEvents?.off?.('playQualityUpdate', onPlayQuality);
      coreEvents?.off?.('publishQualityUpdate', onPublishQuality);
    };
  }, [isInCall, currentUser.id]);

  useEffect(() => {
    if (!hasJoinedIntent) {
      joinedRef.current = false;
      setIsInCall(false);
      setIsLocalCameraOn(false);
      setIsScreenSharing(false);
      setRemoteParticipants([]);
      return;
    }

    const rawAppId = (import.meta.env.VITE_ZEGO_APP_ID as string | undefined)?.trim();
    const rawSecret = (
      (import.meta.env.VITE_ZEGO_SERVER_SECRET as string | undefined) ?? ''
    ).trim();

    const appID = Number(rawAppId);
    const serverSecret = rawSecret;

    if (
      !rawAppId ||
      Number.isNaN(appID) ||
      appID <= 0 ||
      !serverSecret ||
      serverSecret === 'YOUR_SERVER_SECRET_HERE' ||
      rawAppId === 'YOUR_APP_ID_HERE'
    ) {
      setConfigError(
        'ZEGOCLOUD credentials are not configured yet. Add your VITE_ZEGO_APP_ID and VITE_ZEGO_SERVER_SECRET to .env (and Vercel Environment Variables) to enable voice & video rooms.'
      );
      return;
    }

    const containerEl = containerRef.current;
    if (!containerEl) return;

    applyDarkObsidianStageTheme(containerEl);
    const themeObserver = new MutationObserver(() => {
      applyDarkObsidianStageTheme(containerEl);
    });
    themeObserver.observe(containerEl, { childList: true, subtree: true });

    let cancelled = false;
    setConfigError(null);
    setScreenShareError(null);
    joinedRef.current = false;
    const initialStartMuted =
      voiceModeRef.current === 'ptt' ? !isPttTalkingRef.current : isMutedRef.current;
    zegoMicOpenRef.current = !initialStartMuted;
    setIsInCall(false);
    setIsScreenSharing(false);

    if (zpRef.current) {
      try {
        zpRef.current.destroy();
      } catch {
        // Ignore cleanup errors
      }
      zpRef.current = null;
    }

    const userId = currentUser.id || 'user';
    const userName = currentUser.username || currentUser.displayName || 'User';

    const removeParticipantRow = async () => {
      if (!isSupabaseSession || !supabase) return;
      await supabase
        .from('voice_participants')
        .delete()
        .eq('room_id', roomId)
        .eq('user_id', userId);
    };

    const upsertParticipantRow = async (patch?: {
      muted?: boolean;
      deafened?: boolean;
      camera_on?: boolean;
      screen_sharing?: boolean;
    }) => {
      if (!isSupabaseSession || !supabase) return;
      await supabase.from('voice_participants').upsert(
        {
          room_id: roomId,
          user_id: userId,
          room_type: roomType,
          muted: patch?.muted ?? isMutedRef.current,
          deafened: patch?.deafened ?? isDeafenedRef.current,
          camera_on: patch?.camera_on ?? initialCameraOn,
          screen_sharing: patch?.screen_sharing ?? false,
        },
        { onConflict: 'room_id,user_id' }
      );
    };

    const initializeAndJoin = async () => {
      if (isNative) {
        await requestAndroidVoicePermissions();
        if (cancelled) return;
      }

      if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
        isProbingPermissionRef.current = true;
        try {
          const s = await navigator.mediaDevices.getUserMedia({ audio: true });
          s.getTracks().forEach((t) => t.stop());
        } catch {
          // Proceed even if initial audio probe is declined so Zego handles fallback UI
        } finally {
          isProbingPermissionRef.current = false;
        }
        if (cancelled) return;
      }

      const kitToken = ZegoUIKitPrebuilt.generateKitTokenForTest(
        appID,
        serverSecret,
        roomId,
        userId,
        userName
      );

      const zp = ZegoUIKitPrebuilt.create(kitToken);
      zpRef.current = zp;

      const startMuted =
        voiceModeRef.current === 'ptt' ? !isPttTalkingRef.current : isMutedRef.current;
      zegoMicOpenRef.current = !startMuted;
      if (startMuted && !isMutedRef.current) {
        isMutedRef.current = true;
        setLocalMuted(true);
        onMuteChangeRef.current?.(true);
      }

      zp.joinRoom({
        container: containerEl,
        scenario: {
          mode: ZegoUIKitPrebuilt.GroupCall,
        },
        showPreJoinView: false,
        showLeavingView: false,
        showLeaveRoomConfirmDialog: false,
        turnOnMicrophoneWhenJoining: !startMuted,
        turnOnCameraWhenJoining: joinWithVideo,
        showMyCameraToggleButton: true,
        showMyMicrophoneToggleButton: true,
        showAudioVideoSettingsButton: true,
        showScreenSharingButton: true,
        showUserList: true,
        maxUsers: 20,
        onJoinRoom: () => {
          joinedRef.current = true;
          setIsInCall(true);
          setIsLocalCameraOn(joinWithVideo);
          onJoinedRoomRef.current?.(roomId);
          if (zp.localStream) {
            attachVoiceAnalyser(zp.localStream);
          }
          syncTrackEnabledStates();
          void upsertParticipantRow({
            muted: isMutedRef.current,
            deafened: isDeafenedRef.current,
            camera_on: joinWithVideo,
            screen_sharing: false,
          });
          if (isNative) {
            void startAndroidVoiceNotification({
              channelName: roomTitle,
              serverName,
              isMuted: isMutedRef.current,
              isDeafened: isDeafenedRef.current,
            });
          }
          if (isDeafenedRef.current) {
            applyDeafenToContainer(containerEl, true);
          }
          if (userPrefsRef.current.voiceOutputDeviceId) {
            applyOutputSinkToContainer(
              containerEl,
              userPrefsRef.current.voiceOutputDeviceId
            );
          }
        },
        onUserJoin: (users) => {
          if (!Array.isArray(users) || users.length === 0) return;
          setRemoteParticipants((prev) => {
            const byId = new Map(prev.map((p) => [p.userId, p]));
            for (const u of users) {
              if (!u?.userID || u.userID === currentUser.id) continue;
              const profile = usersById[u.userID];
              byId.set(u.userID, {
                userId: u.userID,
                displayName:
                  profile?.displayName || u.userName || profile?.username || 'Teammate',
              });
            }
            return Array.from(byId.values());
          });
          setMixByUserId((prev) => {
            const next = { ...prev };
            for (const u of users) {
              if (u?.userID && !next[u.userID]) {
                next[u.userID] = readStoredUserMix(u.userID);
              }
            }
            return next;
          });
        },
        onUserLeave: (users) => {
          if (!Array.isArray(users) || users.length === 0) return;
          const leftIds = new Set(users.map((u) => u?.userID).filter(Boolean));
          setRemoteParticipants((prev) => prev.filter((p) => !leftIds.has(p.userId)));
        },
        onLeaveRoom: () => {
          joinedRef.current = false;
          setIsInCall(false);
          setIsLocalCameraOn(false);
          setIsScreenSharing(false);
          setHasJoinedIntent(false);
          setRemoteParticipants([]);
          isPttTalkingRef.current = false;
          setIsPttTalking(false);
          voiceFxProcessorRef.current?.dispose();
          voiceFxProcessorRef.current = null;
          audioMixerRef.current?.dispose();
          audioMixerRef.current = null;
          onLeftRoomRef.current?.(roomId);
          void stopPublishedAndroidScreenShare();
          void removeParticipantRow();
          if (isNative) {
            void stopAndroidVoiceNotification();
          }
        },
        onMicrophoneStateUpdated: (state) => {
          const nextMicOpen = state === 'ON';
          const nextMuted = !nextMicOpen;
          zegoMicOpenRef.current = nextMicOpen;

          // If in PTT mode and user is NOT holding Talk, prevent Zego's async state from leaving mic open
          if (voiceModeRef.current === 'ptt' && nextMicOpen && !isPttTalkingRef.current) {
            window.setTimeout(() => {
              if (
                joinedRef.current &&
                voiceModeRef.current === 'ptt' &&
                !isPttTalkingRef.current &&
                zegoMicOpenRef.current
              ) {
                zegoMicOpenRef.current = false;
                toggleZegoMicState(containerRef.current, zpRef.current, true);
              }
              syncTrackEnabledStates();
            }, 60);
            return;
          }

          if (isMutedRef.current !== nextMuted) {
            isMutedRef.current = nextMuted;
            setLocalMuted(nextMuted);
            onMuteChangeRef.current?.(nextMuted);
          }
          syncTrackEnabledStates();

          if (!joinedRef.current) return;
          if (isSupabaseSession && supabase) {
            void supabase
              .from('voice_participants')
              .update({ muted: nextMuted })
              .eq('room_id', roomId)
              .eq('user_id', userId);
          }
          if (isNative) {
            void updateAndroidVoiceNotification({
              channelName: roomTitle,
              serverName,
              isMuted: nextMuted,
              isDeafened: isDeafenedRef.current,
            });
          }
        },
        onCameraStateUpdated: (state) => {
          setIsLocalCameraOn(state === 'ON');
          if (!joinedRef.current || !isSupabaseSession || !supabase) return;
          void supabase
            .from('voice_participants')
            .update({ camera_on: state === 'ON' })
            .eq('room_id', roomId)
            .eq('user_id', userId);
        },
        onScreenSharingStreamUpdated: (state) => {
          const sharing = state === 'published' || state === 'created';
          setIsScreenSharing(sharing);
          if (state === 'closed') {
            void stopPublishedAndroidScreenShare();
          }
          if (!joinedRef.current || !isSupabaseSession || !supabase) return;
          void supabase
            .from('voice_participants')
            .update({ screen_sharing: sharing })
            .eq('room_id', roomId)
            .eq('user_id', userId);
        },
      });
    };

    void initializeAndJoin();

    const handleUnload = () => {
      if (!joinedRef.current) return;
      if (isNative) {
        void stopAndroidScreenShare();
        void stopAndroidVoiceNotification();
      }
      const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
      const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as
        | string
        | undefined;
      if (isSupabaseSession && supabaseUrl && supabaseAnonKey) {
        const token = accessTokenRef.current ?? supabaseAnonKey;
        const endpoint = `${supabaseUrl}/rest/v1/voice_participants?room_id=eq.${encodeURIComponent(roomId)}&user_id=eq.${encodeURIComponent(userId)}`;
        try {
          void fetch(endpoint, {
            method: 'DELETE',
            keepalive: true,
            headers: {
              apikey: supabaseAnonKey,
              Authorization: `Bearer ${token}`,
            },
          });
        } catch {
          void removeParticipantRow();
        }
      }
    };

    window.addEventListener('beforeunload', handleUnload);
    window.addEventListener('pagehide', handleUnload);

    return () => {
      cancelled = true;
      themeObserver.disconnect();
      window.removeEventListener('beforeunload', handleUnload);
      window.removeEventListener('pagehide', handleUnload);

      if (analyserSourceRef.current) {
        try {
          analyserSourceRef.current.disconnect();
        } catch {
          // Ignore disconnect errors
        }
        analyserSourceRef.current = null;
      }
      analyserRef.current = null;
      analyserTrackIdRef.current = null;
      trackedMicTracksRef.current.clear();

      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        void audioCtxRef.current.close().catch(() => undefined);
        audioCtxRef.current = null;
      }

      voiceFxProcessorRef.current?.dispose();
      voiceFxProcessorRef.current = null;
      audioMixerRef.current?.dispose();
      audioMixerRef.current = null;

      void stopPublishedAndroidScreenShare();
      if (isNative) {
        void stopAndroidVoiceNotification();
      }

      if (joinedRef.current) {
        joinedRef.current = false;
        setIsInCall(false);
        onLeftRoomRef.current?.(roomId);
        void removeParticipantRow();
      }

      if (zpRef.current) {
        try {
          zpRef.current.destroy();
        } catch {
          // Ignore destroy errors
        }
        zpRef.current = null;
      }
    };
  }, [
    roomId,
    roomType,
    roomTitle,
    serverName,
    currentUser.id,
    currentUser.username,
    currentUser.displayName,
    initialCameraOn,
    hasJoinedIntent,
    joinWithVideo,
    isSupabaseSession,
    isNative,
    attachVoiceAnalyser,
    stopPublishedAndroidScreenShare,
    syncTrackEnabledStates,
  ]);

  return (
    <div className="flex h-[100dvh] max-h-full min-h-0 w-full max-w-full flex-1 flex-col gap-3 overflow-y-auto overflow-x-hidden bg-[#121218] p-3 pb-[calc(16px+env(safe-area-inset-bottom))] sm:p-5 sm:pb-5">
      {/* Room Header Card */}
      <div className="flex shrink-0 flex-col gap-3 rounded-2xl border border-[#9D4EDD]/30 bg-[#1E1B2E] px-4 py-3.5 shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#9D4EDD]/20 text-[#c77dff]">
              <Radio className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white sm:text-base">{roomTitle}</h2>
              <p className="text-xs text-zinc-400">{roomSubtitle}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setWatchPartyOpen((v) => {
                  const next = !v;
                  if (next) pushBackHistoryGuard('watchParty');
                  return next;
                })
              }
              className={
                watchPartyOpen
                  ? 'inline-flex items-center gap-1.5 rounded-full border border-[#9D4EDD] bg-[#9D4EDD]/30 px-3 py-1 text-xs font-bold text-white shadow-[0_0_16px_rgba(157,78,221,0.5)] transition'
                  : 'inline-flex items-center gap-1.5 rounded-full border border-[#9D4EDD]/45 bg-[#121218] px-3 py-1 text-xs font-semibold text-purple-100 transition hover:border-[#9D4EDD] hover:text-white'
              }
              title="Toggle Shared YouTube & Music Watch Party"
            >
              <Music className="h-3.5 w-3.5 text-[#c77dff]" />
              <span>Watch Party</span>
              {watchPartyState.queue.length > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#9D4EDD] px-1.5 py-0.5 text-[9px] font-extrabold text-white">
                  {watchPartyState.isPlaying ? 'LIVE' : watchPartyState.queue.length}
                </span>
              )}
            </button>

            {roomType === 'channel' && onPingSquad && (
              <button
                type="button"
                disabled={pingingSquad || squadCooldownSeconds > 0}
                onClick={() => {
                  setPingingSquad(true);
                  void Promise.resolve(onPingSquad())
                    .then(() => {
                      setSquadPingedFeedback(true);
                      window.setTimeout(() => setSquadPingedFeedback(false), 2500);
                    })
                    .finally(() => setPingingSquad(false));
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#9D4EDD] bg-[#9D4EDD] px-3 py-1 text-xs font-bold text-white shadow-[0_0_18px_rgba(157,78,221,0.55)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-55"
                title="Post a Squad Call card to #general"
              >
                {pingingSquad ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : squadPingedFeedback ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <Flame className="h-3.5 w-3.5 text-amber-200" />
                )}
                {squadPingedFeedback
                  ? 'Squad Pinged!'
                  : squadCooldownSeconds > 0
                    ? `Cooldown ${squadCooldownSeconds}s`
                    : 'Ping Squad'}
              </button>
            )}
            {isNativeAndroid && isInCall && (
              <button
                type="button"
                disabled={screenShareLoading}
                onClick={() => void handleToggleNativeScreenShare()}
                className={
                  isScreenSharing
                    ? 'inline-flex items-center gap-1.5 rounded-full border border-rose-500/40 bg-rose-500/20 px-3 py-1 text-xs font-semibold text-rose-200 transition hover:bg-rose-500/30 disabled:opacity-60'
                    : 'inline-flex items-center gap-1.5 rounded-full border border-[#9D4EDD]/45 bg-[#121218] px-3 py-1 text-xs font-semibold text-purple-100 transition hover:border-[#9D4EDD] disabled:opacity-60'
                }
              >
                {screenShareLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : isScreenSharing ? (
                  <MonitorOff className="h-3.5 w-3.5" />
                ) : (
                  <MonitorUp className="h-3.5 w-3.5" />
                )}
                {isScreenSharing ? 'Stop Sharing' : 'Share Screen'}
              </button>
            )}
            {!isNativeAndroid && isMobile && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#9D4EDD]/30 bg-[#121218] px-2.5 py-1 text-[11px] text-zinc-300">
                <MonitorOff className="h-3 w-3 text-[#9D4EDD]" />
                Screen Share: Android App / Desktop
              </span>
            )}
            <span
              className={
                isInCall
                  ? 'inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-300'
                  : 'inline-flex items-center gap-1.5 rounded-full border border-[#9D4EDD]/30 bg-[#121218] px-3 py-1 text-xs font-medium text-purple-200'
              }
            >
              <Users className="h-3.5 w-3.5" />
              {isInCall
                ? 'Connected'
                : hasJoinedIntent
                  ? 'Connecting...'
                  : participantCount > 0
                    ? `${participantCount} in room`
                    : 'Ready to join'}
            </span>
          </div>
        </div>

        {/* Always-Visible Primary Join / Leave Action Row Below Ready-to-Join Status */}
        {!hasJoinedIntent && !configError ? (
          <div className="flex flex-col gap-2 pt-0.5 sm:flex-row">
            <button
              type="button"
              onClick={() => handleJoinLobby(false)}
              className="inline-flex min-h-[48px] w-full flex-1 items-center justify-center gap-2 rounded-xl bg-[#9D4EDD] px-4 py-2.5 text-sm font-semibold text-white shadow-[0_0_20px_rgba(157,78,221,0.45)] transition hover:bg-[#8B3ED1] active:scale-[0.99]"
            >
              <Mic className="h-4 w-4" />
              <span>Join Voice Lobby (Audio Only)</span>
            </button>
            <button
              type="button"
              onClick={() => handleJoinLobby(true)}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-[#9D4EDD]/50 bg-[#121218] px-4 py-2.5 text-sm font-semibold text-purple-100 transition hover:border-[#9D4EDD] hover:bg-[#9D4EDD]/20 sm:w-auto sm:shrink-0"
            >
              <Video className="h-4 w-4 text-[#c77dff]" />
              <span>Join with Video</span>
            </button>
          </div>
        ) : hasJoinedIntent && !configError ? (
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <button
              type="button"
              onClick={handleLeaveLobby}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-rose-500/45 bg-rose-600 px-4 py-2 text-sm font-semibold text-white shadow-lg shadow-rose-900/30 transition hover:bg-rose-500 active:scale-[0.99]"
            >
              <PhoneOff className="h-4 w-4" />
              <span>{isInCall ? 'Leave Lobby' : 'Cancel / Leave'}</span>
            </button>
          </div>
        ) : null}
      </div>

      {/* Audio Mode & Noise Suppression Control Bar */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#9D4EDD]/25 bg-[#1E1B2E] px-3.5 py-2.5">
        {/* Segmented Open Mic | Push-to-Talk Toggle */}
        <div className="inline-flex items-center rounded-xl border border-violet-500/20 bg-[#121218] p-0.5">
          <button
            type="button"
            onClick={() => handleSelectVoiceMode('open')}
            className={
              voiceMode === 'open'
                ? 'inline-flex items-center gap-1.5 rounded-lg bg-[#9D4EDD] px-3 py-1.5 text-xs font-bold text-white shadow-[0_0_12px_rgba(157,78,221,0.45)] transition'
                : 'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-zinc-400 transition hover:text-zinc-100'
            }
          >
            <Mic className="h-3.5 w-3.5" />
            Open Mic
          </button>
          <button
            type="button"
            onClick={() => handleSelectVoiceMode('ptt')}
            className={
              voiceMode === 'ptt'
                ? 'inline-flex items-center gap-1.5 rounded-lg bg-[#9D4EDD] px-3 py-1.5 text-xs font-bold text-white shadow-[0_0_12px_rgba(157,78,221,0.45)] transition'
                : 'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-zinc-400 transition hover:text-zinc-100'
            }
          >
            <Radio className="h-3.5 w-3.5" />
            Push-to-Talk
          </button>
        </div>

        {/* Noise Filter + Voice Gate Sensitivity + Mini Level Meter */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleToggleNoiseFilter}
            className={
              noiseFilterEnabled
                ? 'inline-flex items-center gap-1.5 rounded-xl border border-[#9D4EDD]/60 bg-[#9D4EDD]/20 px-3 py-1.5 text-xs font-semibold text-purple-100 transition hover:bg-[#9D4EDD]/30'
                : 'inline-flex items-center gap-1.5 rounded-xl border border-zinc-700/70 bg-[#121218] px-3 py-1.5 text-xs font-semibold text-zinc-400 transition hover:text-zinc-200'
            }
          >
            {noiseFilterEnabled ? (
              <ShieldCheck className="h-3.5 w-3.5 text-[#c77dff]" />
            ) : (
              <Shield className="h-3.5 w-3.5" />
            )}
            Noise Filter: {noiseFilterEnabled ? 'ON' : 'OFF'}
          </button>

          {noiseFilterEnabled && (
            <div className="flex items-center gap-2 rounded-xl border border-violet-500/20 bg-[#121218] px-2.5 py-1">
              <SlidersHorizontal className="h-3 w-3 shrink-0 text-[#9D4EDD]" />
              <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                Sensitivity
              </span>
              <input
                type="range"
                min={0}
                max={2}
                step={1}
                value={sensitivityIndex}
                onChange={(e) => {
                  const idx = Number(e.target.value);
                  const chosen = SENSITIVITY_OPTIONS[idx]?.id ?? 'medium';
                  handleChangeSensitivity(chosen);
                }}
                aria-label="Noise gate sensitivity"
                className="h-1.5 w-16 cursor-pointer accent-[#9D4EDD]"
              />
              <span className="min-w-[44px] text-[11px] font-semibold text-purple-200">
                {SENSITIVITY_OPTIONS[sensitivityIndex]?.label}
              </span>
            </div>
          )}

          {/* Live Mini Audio-Level Bar + Gate Threshold Indicator */}
          <div
            className="flex items-center gap-2 rounded-xl border border-violet-500/20 bg-[#121218] px-2.5 py-1.5"
            title={
              noiseFilterEnabled
                ? isGateActive
                  ? 'Voice gate active — filtering background noise'
                  : 'Voice gate open — transmitting audio'
                : 'Microphone input level'
            }
          >
            <div className="relative h-2 w-20 overflow-hidden rounded-full bg-[#1E1B2E]">
              <div
                className={
                  micLevel >= currentThreshold
                    ? 'h-full rounded-full bg-gradient-to-r from-[#9D4EDD] to-emerald-400 transition-[width] duration-75'
                    : 'h-full rounded-full bg-zinc-500/70 transition-[width] duration-75'
                }
                style={{ width: `${micLevel}%` }}
              />
              {noiseFilterEnabled && (
                <div
                  className="pointer-events-none absolute inset-y-0 w-0.5 bg-white/80"
                  style={{ left: `${currentThreshold}%` }}
                />
              )}
            </div>
            <span className="w-12 text-[10px] font-semibold text-zinc-400">
              {voiceMode === 'ptt' && !isPttTalking
                ? 'PTT Idle'
                : isGateActive && noiseFilterEnabled
                  ? 'Gated'
                  : micLevel > 0
                    ? 'Voice'
                    : 'Quiet'}
            </span>
          </div>
        </div>
      </div>

      {screenShareError && (
        <div className="flex shrink-0 items-center justify-between rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-200">
          <span>{screenShareError}</span>
          <button
            type="button"
            onClick={() => setScreenShareError(null)}
            className="ml-3 font-semibold text-amber-300 hover:text-amber-100"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Shared YouTube & Music Watch-Party Queue Drawer */}
      {watchPartyOpen && (
        <WatchPartyPlayer
          state={watchPartyState}
          currentUserId={currentUser.id}
          currentUserName={currentUser.displayName || currentUser.username || 'Member'}
          onBroadcastState={handleBroadcastWatchParty}
          onCloseDrawer={() => setWatchPartyOpen(false)}
        />
      )}

      {/* Connected Participants Strip: Live Ping Quality & Tap-to-Mix 0%-200% Volume */}
      {isInCall && (
        <VoiceParticipantMixBar
          participants={[
            {
              userId: currentUser.id,
              displayName: currentUser.displayName || currentUser.username || 'You',
              userProfile: currentUser,
              isLocal: true,
              pingMs: networkStatsByUserId[currentUser.id]?.pingMs ?? null,
              tier: networkStatsByUserId[currentUser.id]?.tier ?? 'excellent',
            },
            ...remoteParticipants.map((rp) => {
              const profile = usersById[rp.userId];
              const stat = networkStatsByUserId[rp.userId];
              return {
                userId: rp.userId,
                displayName: profile?.displayName || rp.displayName,
                userProfile: profile,
                isLocal: false,
                pingMs: stat?.pingMs ?? null,
                tier: stat?.tier ?? 'excellent',
              } satisfies VoiceParticipantTelemetry;
            }),
          ]}
          mixByUserId={mixByUserId}
          onChangeUserMix={handleUserMixChange}
        />
      )}

      {configError ? (
        <div className="flex min-h-[260px] w-full flex-1 flex-col items-center justify-center rounded-2xl border border-amber-500/30 bg-[#1E1B2E] p-6 text-center">
          <AlertCircle className="mb-3 h-10 w-10 text-amber-400" />
          <h3 className="text-base font-bold text-white">
            ZEGOCLOUD Setup Required
          </h3>
          <p className="mt-2 max-w-md text-xs leading-relaxed text-zinc-300">
            {configError}
          </p>
        </div>
      ) : !hasJoinedIntent ? (
        <div className="mychat-voice-stage relative flex min-h-[260px] w-full flex-1 flex-col items-center justify-center overflow-hidden rounded-2xl border border-purple-500/20 bg-[#121218] p-5 text-center">
          <div className="flex w-full max-w-sm flex-col items-center rounded-2xl border border-purple-500/20 bg-[#1E1B2E] p-6 shadow-[0_0_32px_rgba(157,78,221,0.16)]">
            <div className="relative mb-3 rounded-full p-1 ring-2 ring-[#9D4EDD]/60">
              <UserAvatar user={currentUser} size="xl" />
            </div>
            <p className="text-base font-bold text-white">
              {currentUser.displayName || currentUser.username}
            </p>
            <div className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-purple-500/25 bg-[#121218] px-3 py-1 text-xs font-medium text-zinc-300">
              <VideoOff className="h-3.5 w-3.5 text-[#c77dff]" />
              <span>Camera is off</span>
            </div>
            <p className="mt-2.5 text-xs text-zinc-400">
              {voiceMode === 'ptt'
                ? 'Push-to-Talk armed — tap Join Voice Lobby when ready'
                : 'Microphone ready — tap Join Voice Lobby to talk'}
            </p>
          </div>
        </div>
      ) : (
        <div className="mychat-voice-stage relative min-h-[280px] w-full flex-1 overflow-hidden rounded-2xl border border-purple-500/20 bg-[#121218]">
          <div ref={containerRef} className="mychat-voice-stage h-full w-full bg-[#121218]" />

          {/* Quick Camera Flip Overlay Button when Video is Enabled */}
          {isInCall && isLocalCameraOn && (
            <button
              type="button"
              disabled={flippingCamera}
              onClick={() => void handleFlipCamera()}
              className="absolute right-3 top-3 z-20 inline-flex min-h-[40px] min-w-[40px] items-center justify-center gap-1.5 rounded-xl border border-[#9D4EDD]/65 bg-[#1E1B2E]/90 px-3 py-2 text-xs font-bold text-white shadow-[0_6px_20px_rgba(157,78,221,0.4)] backdrop-blur-md transition hover:bg-[#9D4EDD] disabled:opacity-60"
              title={`Switch to ${cameraFacing === 'user' ? 'Back' : 'Front'} Camera`}
            >
              <SwitchCamera className={flippingCamera ? 'h-4 w-4 animate-spin' : 'h-4 w-4 text-[#e0aaff]'} />
              <span>{cameraFacing === 'user' ? 'Flip Cam' : 'Front Cam'}</span>
            </button>
          )}

          {audioOutputToast && (
            <div className="pointer-events-none absolute inset-x-3 bottom-3 z-20 flex justify-center">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#9D4EDD]/60 bg-[#1E1B2E]/95 px-3.5 py-1.5 text-xs font-semibold text-purple-100 shadow-lg backdrop-blur-md">
                <Volume2 className="h-3.5 w-3.5 text-[#c77dff]" />
                <span>{audioOutputToast}</span>
              </div>
            </div>
          )}

          {soundboardToast && (
            <div className="pointer-events-none absolute inset-x-3 top-3 z-20 flex justify-center">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#9D4EDD]/70 bg-[#1E1B2E]/95 px-3.5 py-1.5 text-xs font-bold text-white shadow-[0_6px_22px_rgba(157,78,221,0.45)] backdrop-blur-md">
                <Volume2 className="h-3.5 w-3.5 text-[#c77dff]" />
                <span>{soundboardToast.text}</span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Lobby Soundboard Drawer (compact & scrollable above controls) */}
      <Soundboard
        open={soundboardOpen}
        muted={soundboardMuted}
        cooldownsById={soundboardCooldowns}
        onToggleMute={handleToggleSoundboardMute}
        onTriggerSound={handleTriggerSoundboard}
        onClose={() => setSoundboardOpen(false)}
      />

      {/* Live Voice FX / Voice Skins Drawer */}
      {voiceFxOpen && (
        <div className="shrink-0 rounded-2xl border border-[#9D4EDD]/45 bg-[#1E1B2E] p-3 shadow-[0_0_24px_rgba(157,78,221,0.22)]">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#c77dff]" />
              <div>
                <p className="text-xs font-bold text-white">
                  Live Voice Changer / Skins
                </p>
                <p className="text-[10px] text-zinc-400">
                  Real-time Web Audio FX — switches seamlessly without dropping the call
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setVoiceFxOpen(false)}
              className="rounded-lg p-1 text-zinc-400 hover:bg-[#121218] hover:text-white"
              title="Close Voice FX"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {VOICE_FX_OPTIONS.map((fx) => {
              const active = voiceFxMode === fx.id;
              return (
                <button
                  key={fx.id}
                  type="button"
                  onClick={() => handleSelectVoiceFx(fx.id)}
                  className={
                    active
                      ? 'flex flex-col items-start gap-0.5 rounded-xl border border-[#c77dff] bg-[#9D4EDD]/30 px-2.5 py-2 text-left shadow-[0_0_14px_rgba(157,78,221,0.45)] transition'
                      : 'flex flex-col items-start gap-0.5 rounded-xl border border-violet-500/20 bg-[#121218] px-2.5 py-2 text-left transition hover:border-[#9D4EDD]/55 hover:bg-[#191528]'
                  }
                >
                  <div className="flex w-full items-center justify-between gap-1">
                    <span className="text-sm">{fx.emoji}</span>
                    {active && (
                      <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_6px_#34d399]" />
                    )}
                  </div>
                  <span className="text-xs font-bold text-white">{fx.label}</span>
                  <span className="line-clamp-1 text-[10px] text-zinc-400">
                    {fx.description}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Voice Lobby Bottom Quick-Control Bar */}
      <div className="flex w-full max-w-full shrink-0 flex-col gap-2.5 rounded-2xl border border-[#9D4EDD]/25 bg-[#1E1B2E] px-3 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const nextMuted = !isMutedRef.current;
              syncZegoDesiredMute(nextMuted);
              syncTrackEnabledStates();
              if (isNative) {
                void updateAndroidVoiceNotification({
                  channelName: roomTitle,
                  serverName,
                  isMuted: nextMuted,
                  isDeafened: isDeafenedRef.current,
                });
              }
            }}
            className={
              isMuted
                ? 'inline-flex items-center gap-1.5 rounded-xl border border-rose-500/45 bg-rose-500/15 px-3 py-1.5 text-xs font-semibold text-rose-200 transition hover:bg-rose-500/25'
                : 'inline-flex items-center gap-1.5 rounded-xl border border-[#9D4EDD]/40 bg-[#121218] px-3 py-1.5 text-xs font-semibold text-zinc-100 transition hover:border-[#9D4EDD]'
            }
            title={isMuted ? 'Unmute Mic' : 'Mute Mic'}
          >
            {isMuted ? (
              <MicOff className="h-3.5 w-3.5 text-rose-300" />
            ) : (
              <Mic className="h-3.5 w-3.5 text-emerald-400" />
            )}
            <span>{isMuted ? 'Muted' : 'Mic On'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const nextDeafened = !isDeafenedRef.current;
              isDeafenedRef.current = nextDeafened;
              setLocalDeafened(nextDeafened);
              onDeafenChangeRef.current?.(nextDeafened);
              applyDeafenToContainer(containerRef.current, nextDeafened);
              if (isNative) {
                void updateAndroidVoiceNotification({
                  channelName: roomTitle,
                  serverName,
                  isMuted: isMutedRef.current,
                  isDeafened: nextDeafened,
                });
              }
            }}
            className={
              isDeafened
                ? 'inline-flex items-center gap-1.5 rounded-xl border border-rose-500/45 bg-rose-500/15 px-3 py-1.5 text-xs font-semibold text-rose-200 transition hover:bg-rose-500/25'
                : 'inline-flex items-center gap-1.5 rounded-xl border border-[#9D4EDD]/40 bg-[#121218] px-3 py-1.5 text-xs font-semibold text-zinc-100 transition hover:border-[#9D4EDD]'
            }
            title={isDeafened ? 'Undeafen Audio' : 'Deafen Audio'}
          >
            {isDeafened ? (
              <VolumeX className="h-3.5 w-3.5 text-rose-300" />
            ) : (
              <Headphones className="h-3.5 w-3.5 text-[#c77dff]" />
            )}
            <span>{isDeafened ? 'Deafened' : 'Deafen'}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              setWatchPartyOpen((v) => {
                const next = !v;
                if (next) pushBackHistoryGuard('watchParty');
                return next;
              })
            }
            className={
              watchPartyOpen
                ? 'inline-flex items-center gap-1.5 rounded-xl border border-[#9D4EDD] bg-[#9D4EDD]/30 px-3 py-1.5 text-xs font-bold text-white shadow-[0_0_14px_rgba(157,78,221,0.45)] transition'
                : 'inline-flex items-center gap-1.5 rounded-xl border border-[#9D4EDD]/40 bg-[#121218] px-3 py-1.5 text-xs font-semibold text-purple-100 transition hover:border-[#9D4EDD]'
            }
            title="Toggle Watch Party"
          >
            <Music className="h-3.5 w-3.5 text-[#c77dff]" />
            <span>Watch Party</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSoundboardOpen((v) => {
                const next = !v;
                if (next) pushBackHistoryGuard('soundboard');
                return next;
              });
              setVoiceFxOpen(false);
            }}
            className={
              soundboardOpen
                ? 'inline-flex items-center gap-1.5 rounded-xl border border-[#9D4EDD] bg-[#9D4EDD] px-3 py-1.5 text-xs font-bold text-white shadow-[0_0_16px_rgba(157,78,221,0.55)] transition'
                : 'inline-flex items-center gap-1.5 rounded-xl border border-[#9D4EDD]/45 bg-[#121218] px-3 py-1.5 text-xs font-semibold text-purple-100 transition hover:border-[#9D4EDD] hover:text-white'
            }
            title="Toggle Lobby Soundboard"
          >
            {soundboardMuted ? (
              <VolumeX className="h-3.5 w-3.5 text-rose-300" />
            ) : (
              <Volume2 className="h-3.5 w-3.5 text-[#e0aaff]" />
            )}
            <span>Soundboard</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setVoiceFxOpen((v) => {
                const next = !v;
                if (next) pushBackHistoryGuard('voiceFx');
                return next;
              });
              setSoundboardOpen(false);
            }}
            className={
              voiceFxOpen || voiceFxMode !== 'normal'
                ? 'inline-flex min-h-[40px] min-w-[40px] items-center justify-center gap-1.5 rounded-xl border border-[#9D4EDD] bg-[#9D4EDD]/30 px-3 py-1.5 text-xs font-bold text-white shadow-[0_0_14px_rgba(157,78,221,0.45)] transition'
                : 'inline-flex min-h-[40px] min-w-[40px] items-center justify-center gap-1.5 rounded-xl border border-[#9D4EDD]/45 bg-[#121218] px-3 py-1.5 text-xs font-semibold text-purple-100 transition hover:border-[#9D4EDD] hover:text-white'
            }
            title="Live Voice Changer / Skins"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#c77dff]" />
            <span>
              Voice FX
              {voiceFxMode !== 'normal'
                ? `: ${VOICE_FX_OPTIONS.find((f) => f.id === voiceFxMode)?.shortLabel ?? voiceFxMode}`
                : ''}
            </span>
          </button>

          {/* One-Tap Audio Output Route Cycle (Speaker / Earpiece / Bluetooth) */}
          <button
            type="button"
            onClick={() => void handleCycleAudioOutput()}
            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center gap-1.5 rounded-xl border border-[#9D4EDD]/45 bg-[#121218] px-3 py-1.5 text-xs font-semibold text-purple-100 transition hover:border-[#9D4EDD] hover:text-white"
            title="Switch Audio Output (Speaker / Earpiece / Bluetooth)"
          >
            {audioOutputRoute === 'bluetooth' ? (
              <Bluetooth className="h-3.5 w-3.5 text-cyan-300" />
            ) : audioOutputRoute === 'earpiece' ? (
              <Phone className="h-3.5 w-3.5 text-[#c77dff]" />
            ) : (
              <Volume2 className="h-3.5 w-3.5 text-[#e0aaff]" />
            )}
            <span>
              {audioOutputRoute === 'bluetooth'
                ? 'Bluetooth'
                : audioOutputRoute === 'earpiece'
                  ? 'Earpiece'
                  : 'Speaker'}
            </span>
          </button>

          {/* Bottom Controls Flip Camera Button (visible when Camera is On) */}
          {isInCall && isLocalCameraOn && (
            <button
              type="button"
              disabled={flippingCamera}
              onClick={() => void handleFlipCamera()}
              className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center gap-1.5 rounded-xl border border-[#9D4EDD]/55 bg-[#9D4EDD]/20 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-[#9D4EDD] disabled:opacity-60"
              title="Flip Front / Back Camera"
            >
              <SwitchCamera className="h-3.5 w-3.5 text-[#e0aaff]" />
              <span>Flip</span>
            </button>
          )}
        </div>

        {/* Mobile Bottom Action Bar Join / Leave Lobby CTA */}
        {!configError && (
          <div className="flex w-full items-center gap-2 md:hidden">
            {!hasJoinedIntent ? (
              <button
                type="button"
                onClick={() => handleJoinLobby(false)}
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#9D4EDD] px-4 py-2.5 text-sm font-semibold text-white shadow-[0_0_18px_rgba(157,78,221,0.45)] transition hover:bg-[#8B3ED1]"
              >
                <Mic className="h-4 w-4" />
                <span>Join Voice Lobby</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleLeaveLobby}
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-rose-500"
              >
                <PhoneOff className="h-4 w-4" />
                <span>{isInCall ? 'Leave Lobby' : 'Leave'}</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Ergonomic Thumb-Friendly Push-to-Talk Control */}
      {voiceMode === 'ptt' && (
        <div className="shrink-0 rounded-2xl border border-[#9D4EDD]/35 bg-[#1E1B2E] p-2.5 shadow-xl">
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              startPttHold();
            }}
            onPointerUp={(e) => {
              e.preventDefault();
              stopPttHold();
            }}
            onPointerCancel={stopPttHold}
            onTouchStart={startPttHold}
            onTouchEnd={stopPttHold}
            onTouchCancel={stopPttHold}
            onMouseLeave={stopPttHold}
            onContextMenu={(e) => e.preventDefault()}
            style={{
              touchAction: 'none',
              userSelect: 'none',
              WebkitUserSelect: 'none',
            }}
            className={
              isPttTalking
                ? 'relative flex w-full items-center justify-center gap-3 rounded-xl border border-[#c77dff] bg-[#9D4EDD] px-6 py-4 text-sm font-extrabold tracking-wide text-white ring-4 ring-[#9D4EDD]/50 shadow-[0_0_28px_rgba(157,78,221,0.75)] transition active:scale-[0.99] sm:text-base'
                : 'relative flex w-full items-center justify-center gap-3 rounded-xl border border-[#9D4EDD]/45 bg-[#121218] px-6 py-4 text-sm font-bold tracking-wide text-purple-100 transition hover:border-[#9D4EDD] hover:bg-[#9D4EDD]/15 sm:text-base'
            }
          >
            {isPttTalking && (
              <span className="h-3 w-3 animate-ping rounded-full bg-white" />
            )}
            {isPttTalking ? (
              <Mic className="h-5 w-5 text-white" />
            ) : (
              <MicOff className="h-5 w-5 text-[#9D4EDD]" />
            )}
            <span>
              {isPttTalking
                ? 'Transmitting — Release to Mute'
                : isMobile
                  ? 'Hold to Talk'
                  : `Hold to Talk (or Hold ${userPrefs.pttKeybindLabel || 'Space'})`}
            </span>
          </button>
        </div>
      )}
    </div>
  );
}
