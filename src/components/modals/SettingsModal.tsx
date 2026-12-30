import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  Bell,
  BellOff,
  BellRing,
  Camera,
  Check,
  Globe,
  ImagePlus,
  Info,
  Keyboard,
  Loader2,
  Lock,
  LogOut,
  Mic,
  Palette,
  QrCode,
  ScanLine,
  Send,
  Smartphone,
  Sparkles,
  Trash2,
  User,
  X,
} from 'lucide-react';
import {
  dispatchSystemNotification,
  getNotificationMode,
  getNotificationPermissionState,
  refreshNativeNotificationPermissionState,
  requestNotificationPermission,
  setNotificationMode,
  type NotificationPermissionState,
  type NotificationPreferenceMode,
} from '../../utils/notificationManager';
import {
  uploadProfileAvatarImage,
  uploadProfileBannerImage,
} from '../../services/avatarService';
import {
  approveQrLoginSession,
  extractQrTokenFromInput,
} from '../../services/qrLoginService';
import {
  BANNER_COLOR_PRESETS,
  getBannerPresentation,
} from '../../lib/banner';
import type { UserProfile, UserSettings } from '../../types';
import { getUiStrings } from '../../utils/i18n';
import { useUserPreferences } from '../../utils/userPreferences';
import { UserAvatar } from '../common/UserAvatar';
import { VoiceSettingsTab } from './settings/VoiceSettingsTab';
import { KeybindsSettingsTab } from './settings/KeybindsSettingsTab';
import { DevicesSessionsTab } from './settings/DevicesSessionsTab';
import { LanguageRegionTab } from './settings/LanguageRegionTab';
import { AboutSettingsTab } from './settings/AboutSettingsTab';
import { cn } from '../../lib/cn';

type SettingsTab =
  | 'account'
  | 'privacy'
  | 'notifications'
  | 'appearance'
  | 'voice'
  | 'keybinds'
  | 'devices'
  | 'language'
  | 'about';

interface SettingsModalProps {
  open: boolean;
  isSupabaseSession: boolean;
  currentUser: UserProfile;
  settings: UserSettings;
  sessionLastSignInAt?: string;
  notificationPermission?: NotificationPermissionState;
  notificationMode?: NotificationPreferenceMode;
  onEnableNotifications?: () => Promise<NotificationPermissionState>;
  onChangeNotificationMode?: (mode: NotificationPreferenceMode) => void;
  onClose: () => void;
  onUpdateProfile: (patch: Partial<UserProfile>) => Promise<void> | void;
  onUpdateSettings: (patch: Partial<UserSettings>) => Promise<void> | void;
  onLogout: () => Promise<void> | void;
}

export function SettingsModal({
  open,
  isSupabaseSession,
  currentUser,
  settings,
  sessionLastSignInAt,
  notificationPermission: propPermission,
  notificationMode: propMode,
  onEnableNotifications,
  onChangeNotificationMode,
  onClose,
  onUpdateProfile,
  onUpdateSettings,
  onLogout,
}: SettingsModalProps) {
  const userPrefs = useUserPreferences();
  const uiStrings = getUiStrings(userPrefs.appLanguage);
  const [tab, setTab] = useState<SettingsTab>('account');
  const [displayName, setDisplayName] = useState(currentUser.displayName);
  const [username, setUsername] = useState(currentUser.username);
  const [customStatus, setCustomStatus] = useState(currentUser.customStatus ?? '');
  const [publicGameUid, setPublicGameUid] = useState(currentUser.publicGameUid ?? '');
  const [bio, setBio] = useState(currentUser.bio);
  const [avatarPreviewUrl, setAvatarPreviewUrl] = useState<string | undefined>(
    currentUser.avatarUrl
  );
  const [bannerPreviewUrl, setBannerPreviewUrl] = useState<string | undefined>(
    currentUser.bannerUrl
  );
  const [bannerColorPreview, setBannerColorPreview] = useState<string>(
    currentUser.bannerColor || BANNER_COLOR_PRESETS[0].value
  );
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [qrPanelOpen, setQrPanelOpen] = useState(false);
  const [qrInput, setQrInput] = useState('');
  const [qrPendingConfirmToken, setQrPendingConfirmToken] = useState<string | null>(null);
  const [qrApproving, setQrApproving] = useState(false);
  const [qrScanningCam, setQrScanningCam] = useState(false);
  const [localNotifPerm, setLocalNotifPerm] = useState<NotificationPermissionState>(() =>
    getNotificationPermissionState()
  );
  const [localNotifMode, setLocalNotifMode] = useState<NotificationPreferenceMode>(() =>
    getNotificationMode(currentUser.id)
  );
  const [notifFeedback, setNotifFeedback] = useState<string | null>(null);
  const [notifBusy, setNotifBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const bannerInputRef = useRef<HTMLInputElement | null>(null);
  const qrVideoRef = useRef<HTMLVideoElement | null>(null);
  const qrStreamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    if (open) {
      setDisplayName(currentUser.displayName);
      setUsername(currentUser.username);
      setCustomStatus(currentUser.customStatus ?? '');
      setPublicGameUid(currentUser.publicGameUid ?? '');
      setBio(currentUser.bio);
      setAvatarPreviewUrl(currentUser.avatarUrl);
      setBannerPreviewUrl(currentUser.bannerUrl);
      setBannerColorPreview(currentUser.bannerColor || BANNER_COLOR_PRESETS[0].value);
      setSaveMessage(null);
      setSaveError(null);
      setQrPanelOpen(false);
      setQrInput('');
      setQrPendingConfirmToken(null);
      setNotifFeedback(null);
      setLocalNotifMode(propMode ?? getNotificationMode(currentUser.id));
      void refreshNativeNotificationPermissionState().then((perm) => setLocalNotifPerm(perm));
    } else {
      qrStreamRef.current?.getTracks().forEach((t) => t.stop());
      qrStreamRef.current = null;
      setQrScanningCam(false);
    }
  }, [open, currentUser]);

  useEffect(() => {
    return () => {
      qrStreamRef.current?.getTracks().forEach((t) => t.stop());
      qrStreamRef.current = null;
    };
  }, []);

  const stopQrCameraScanner = () => {
    qrStreamRef.current?.getTracks().forEach((t) => t.stop());
    qrStreamRef.current = null;
    setQrScanningCam(false);
  };

  const handleStartQrCameraScan = async () => {
    setSaveError(null);
    setSaveMessage(null);
    const Detector = (
      window as unknown as {
        BarcodeDetector?: new (opts?: { formats?: string[] }) => {
          detect: (src: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>>;
        };
      }
    ).BarcodeDetector;

    if (!Detector || !navigator.mediaDevices?.getUserMedia) {
      setSaveError(
        'In-browser camera QR detection is unavailable on this browser. Point your phone camera app at the QR code or paste the QR link below.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      qrStreamRef.current = stream;
      setQrScanningCam(true);

      const detector = new Detector({ formats: ['qr_code'] });
      window.setTimeout(() => {
        if (qrVideoRef.current) {
          qrVideoRef.current.srcObject = stream;
          void qrVideoRef.current.play().catch(() => {});
        }
      }, 60);

      const scanLoop = async () => {
        if (!qrStreamRef.current || !qrVideoRef.current) return;
        try {
          const codes = await detector.detect(qrVideoRef.current);
          const raw = codes[0]?.rawValue;
          if (raw) {
            const parsed = extractQrTokenFromInput(raw);
            if (parsed) {
              setQrInput(raw);
              setQrPendingConfirmToken(parsed);
              stopQrCameraScanner();
              return;
            }
          }
        } catch {
          // Continue scanning
        }
        if (qrStreamRef.current) {
          window.setTimeout(() => void scanLoop(), 350);
        }
      };
      window.setTimeout(() => void scanLoop(), 350);
    } catch (err) {
      setSaveError(
        err instanceof Error
          ? `Camera unavailable (${err.message}). Paste the QR URL instead.`
          : 'Camera unavailable. Paste the QR URL instead.'
      );
    }
  };

  const handleConfirmQrApproval = async () => {
    if (!qrPendingConfirmToken) return;
    setSaveError(null);
    setSaveMessage(null);
    setQrApproving(true);
    try {
      await approveQrLoginSession(qrPendingConfirmToken);
      setSaveMessage('Approved! Your other device is now signed in.');
      setQrPendingConfirmToken(null);
      setQrInput('');
      setQrPanelOpen(false);
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : 'Unable to approve QR login.'
      );
    } finally {
      setQrApproving(false);
    }
  };

  if (!open) return null;

  const handleAvatarSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setSaveMessage(null);
    setSaveError(null);
    const localPreview = URL.createObjectURL(file);
    setAvatarPreviewUrl(localPreview);
    setUploadingAvatar(true);

    try {
      const nextUrl = isSupabaseSession
        ? await uploadProfileAvatarImage(currentUser.id, file)
        : localPreview;
      await onUpdateProfile({ avatarUrl: nextUrl });
      setAvatarPreviewUrl(nextUrl);
      setSaveMessage(
        isSupabaseSession
          ? 'Profile photo uploaded and updated across MyChat!'
          : 'Profile photo preview updated.'
      );
    } catch (err) {
      setAvatarPreviewUrl(currentUser.avatarUrl);
      setSaveError(err instanceof Error ? err.message : 'Unable to upload profile photo.');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleRemoveAvatar = async () => {
    setSaveMessage(null);
    setSaveError(null);
    setUploadingAvatar(true);
    try {
      await onUpdateProfile({ avatarUrl: '' });
      setAvatarPreviewUrl(undefined);
      setSaveMessage('Profile photo removed.');
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Unable to remove photo.');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleBannerSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setSaveMessage(null);
    setSaveError(null);
    const localPreview = URL.createObjectURL(file);
    setBannerPreviewUrl(localPreview);
    setUploadingBanner(true);

    try {
      const nextUrl = isSupabaseSession
        ? await uploadProfileBannerImage(currentUser.id, file)
        : localPreview;
      await onUpdateProfile({ bannerUrl: nextUrl });
      setBannerPreviewUrl(nextUrl);
      setSaveMessage(
        isSupabaseSession
          ? 'Profile banner uploaded and saved!'
          : 'Profile banner preview updated.'
      );
    } catch (err) {
      setBannerPreviewUrl(currentUser.bannerUrl);
      setSaveError(err instanceof Error ? err.message : 'Unable to upload profile banner.');
    } finally {
      setUploadingBanner(false);
    }
  };

  const handleRemoveBanner = async () => {
    setSaveMessage(null);
    setSaveError(null);
    setUploadingBanner(true);
    try {
      await onUpdateProfile({ bannerUrl: '' });
      setBannerPreviewUrl(undefined);
      setSaveMessage('Profile banner image removed.');
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Unable to remove banner.');
    } finally {
      setUploadingBanner(false);
    }
  };

  const handleSelectBannerColor = async (colorValue: string) => {
    setSaveMessage(null);
    setSaveError(null);
    setBannerColorPreview(colorValue);
    setBannerPreviewUrl(undefined);
    try {
      await onUpdateProfile({ bannerColor: colorValue, bannerUrl: '' });
      setSaveMessage(
        isSupabaseSession ? 'Banner color saved!' : 'Banner color preview updated.'
      );
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Unable to update banner color.');
    }
  };

  const handleSaveProfile = async () => {
    setSaveMessage(null);
    setSaveError(null);

    const cleanUsername = username.trim().toLowerCase();
    if (!/^[a-z0-9_.]{3,24}$/.test(cleanUsername)) {
      setSaveError(
        'Username must be 3–24 characters (lowercase letters, numbers, underscores, or dots).'
      );
      return;
    }
    if (!displayName.trim()) {
      setSaveError('Display name cannot be empty.');
      return;
    }

    setSaving(true);
    try {
      const cleanBannerUrl = bannerPreviewUrl?.trim() || '';
      await onUpdateProfile({
        displayName: displayName.trim(),
        username: cleanUsername,
        customStatus: customStatus.trim(),
        publicGameUid: publicGameUid.trim(),
        bio: bio.trim().slice(0, 160),
        bannerColor: bannerColorPreview,
        bannerUrl: cleanBannerUrl,
      });
      setSaveMessage(
        isSupabaseSession
          ? 'Profile saved to Supabase!'
          : 'Profile updated in local UI preview.'
      );
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to save profile.');
    } finally {
      setSaving(false);
    }
  };

  const effectiveNotifPerm = propPermission ?? localNotifPerm;
  const effectiveNotifMode = propMode ?? localNotifMode;

  const handleRequestNotifications = async () => {
    setNotifFeedback(null);
    setNotifBusy(true);
    try {
      const res = await requestNotificationPermission();
      const next = onEnableNotifications ? await onEnableNotifications() : res.state;
      setLocalNotifPerm(next);
      if (next === 'granted') {
        await handleToggleSetting({ desktopNotifications: true });
        setNotifFeedback(res.message);
      } else {
        setNotifFeedback(res.message);
      }
    } finally {
      setNotifBusy(false);
    }
  };

  const handleSendTestNotification = async () => {
    setNotifFeedback(null);
    setNotifBusy(true);
    try {
      let perm = effectiveNotifPerm;
      if (perm !== 'granted') {
        const res = await requestNotificationPermission();
        perm = onEnableNotifications ? await onEnableNotifications() : res.state;
        setLocalNotifPerm(perm);
      }
      const sent = await dispatchSystemNotification({
        title: 'MyChat Test Notification 🔔',
        body: 'Alerts are working! You will get notified for DMs, @mentions & Squad Pings.',
        tag: 'mychat-test',
        forceInAppToast: true,
      });
      setNotifFeedback(
        sent
          ? 'Test notification sent with chime!'
          : 'Unable to dispatch notification on this browser.'
      );
    } finally {
      setNotifBusy(false);
    }
  };

  const handleSelectNotifMode = (mode: NotificationPreferenceMode) => {
    setLocalNotifMode(mode);
    setNotificationMode(currentUser.id, mode);
    onChangeNotificationMode?.(mode);
  };

  const handleToggleSetting = async (patch: Partial<UserSettings>) => {
    setSaveError(null);
    try {
      await onUpdateSettings(patch);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to save setting.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex h-[90dvh] max-h-[650px] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[#9D4EDD]/35 bg-[#121218] shadow-2xl md:h-[620px] md:flex-row"
      >
        {/* Settings Nav */}
        <aside className="flex w-full shrink-0 flex-row items-center gap-1 overflow-x-auto border-b border-violet-500/15 bg-[#0e0c16] p-3 md:w-60 md:flex-col md:items-stretch md:overflow-x-hidden md:overflow-y-auto md:border-b-0 md:border-r">
          <p className="hidden px-2.5 pb-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 md:block">
            {uiStrings.settingsTitle}
          </p>
          {(
            [
              ['account', uiStrings.tabs.account, User],
              ['privacy', uiStrings.tabs.privacy, Lock],
              ['notifications', uiStrings.tabs.notifications, Bell],
              ['appearance', uiStrings.tabs.appearance, Palette],
              ['voice', uiStrings.tabs.voice, Mic],
              ['keybinds', uiStrings.tabs.keybinds, Keyboard],
              ['devices', uiStrings.tabs.devices, Smartphone],
              ['language', uiStrings.tabs.language, Globe],
              ['about', uiStrings.tabs.about, Info],
            ] as const
          ).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={cn(
                'flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold transition',
                tab === key
                  ? 'border border-[#9D4EDD]/55 bg-[#9D4EDD]/25 text-white shadow-[0_0_12px_rgba(157,78,221,0.25)]'
                  : 'text-zinc-400 hover:bg-[#1E1B2E] hover:text-zinc-100'
              )}
            >
              <Icon className="h-4 w-4 shrink-0 text-[#c77dff]" />
              <span className="whitespace-nowrap">{label}</span>
            </button>
          ))}

          <div className="ml-auto shrink-0 md:ml-0 md:mt-auto md:pt-4">
            <button
              type="button"
              onClick={() => void onLogout()}
              className="inline-flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-300 transition hover:bg-rose-500 hover:text-white"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>{isSupabaseSession ? uiStrings.logOut : uiStrings.exitPreview}</span>
            </button>
          </div>
        </aside>

        {/* Content */}
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden bg-[#121218]">
          <div className="flex items-center justify-between border-b border-violet-500/15 bg-[#1E1B2E]/50 px-5 py-4 sm:px-6">
            <div className="min-w-0">
              <h3 className="truncate text-base font-bold text-white">
                {uiStrings.tabs[tab]}
              </h3>
              <p className="truncate text-[11px] text-zinc-400">
                {isSupabaseSession
                  ? uiStrings.changesSyncNote
                  : uiStrings.localPreviewNote}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="shrink-0 rounded-lg p-1.5 text-zinc-400 hover:bg-violet-500/15 hover:text-white"
              title="Close Settings"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="min-w-0 flex-1 space-y-5 overflow-y-auto overflow-x-hidden p-4 sm:p-6">
            {saveError && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
                {saveError}
              </div>
            )}
            {saveMessage && (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200">
                <Check className="h-4 w-4 text-emerald-400" />
                {saveMessage}
              </div>
            )}

            {tab === 'account' && (() => {
              const colorOnlyBanner = getBannerPresentation(bannerColorPreview);
              const cleanPreviewUrl = bannerPreviewUrl?.trim();
              return (
              <div className="overflow-hidden rounded-2xl border border-violet-500/20 bg-[#191528]">
                <div
                  className={cn(
                    'relative z-0 aspect-[5/2] w-full overflow-hidden transition-all',
                    colorOnlyBanner.className
                  )}
                  style={colorOnlyBanner.style}
                >
                  {cleanPreviewUrl && (
                    <img
                      src={cleanPreviewUrl}
                      alt="Profile banner preview"
                      className="h-full w-full object-cover object-center"
                    />
                  )}
                  <span className="absolute right-3 top-2.5 rounded-full bg-black/55 px-2.5 py-0.5 text-[10px] font-semibold text-zinc-200 backdrop-blur-xs">
                    Live Profile Preview • 5:2
                  </span>
                </div>
                <div className="px-4 pb-5 sm:px-5">
                  <div className="mb-3 flex flex-wrap items-start justify-between gap-3 pt-2">
                    <div className="flex items-start gap-3">
                      <div className="relative z-20 -mt-10 shrink-0">
                        <UserAvatar
                          user={{ ...currentUser, displayName, avatarUrl: avatarPreviewUrl }}
                          size="xl"
                          className="rounded-full ring-4 ring-[#191528]"
                        />
                      </div>
                      <div className="relative z-20 flex flex-wrap items-center gap-2">
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          onChange={(e) => void handleAvatarSelected(e)}
                          className="hidden"
                        />
                        <button
                          type="button"
                          disabled={uploadingAvatar}
                          onClick={() => fileInputRef.current?.click()}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-violet-500 disabled:opacity-60"
                        >
                          {uploadingAvatar ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Camera className="h-3.5 w-3.5" />
                          )}
                          Upload Photo
                        </button>
                        {avatarPreviewUrl && (
                          <button
                            type="button"
                            disabled={uploadingAvatar}
                            onClick={() => void handleRemoveAvatar()}
                            className="inline-flex items-center gap-1 rounded-xl border border-zinc-700 bg-[#110e1b] px-2.5 py-1.5 text-xs font-medium text-zinc-300 hover:border-rose-500/40 hover:text-rose-300"
                            title="Remove photo"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Remove
                          </button>
                        )}
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-violet-500/15 px-2.5 py-1 text-[11px] font-medium text-violet-200">
                      <Sparkles className="h-3 w-3" /> {currentUser.tag}
                    </span>
                  </div>
                  <p className="mb-3 text-[11px] text-zinc-400">
                    Supported formats: JPG, PNG, or WebP up to 5 MB.
                  </p>

                  {/* Profile Banner / Background Picker */}
                  <div className="mb-4 rounded-xl border border-violet-500/20 bg-[#120f1e] p-3.5">
                    <div>
                      <p className="text-xs font-semibold text-white">
                        Profile Banner / Background
                      </p>
                      <p className="text-[11px] text-zinc-400">
                        Pick a preset gradient, paste an image URL, or upload from your gallery
                      </p>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      {BANNER_COLOR_PRESETS.map((preset) => {
                        const isSelected =
                          !bannerPreviewUrl && bannerColorPreview === preset.value;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            title={preset.label}
                            onClick={() => void handleSelectBannerColor(preset.value)}
                            style={{ background: preset.value }}
                            className={cn(
                              'h-7 w-7 rounded-lg border transition hover:scale-105',
                              isSelected
                                ? 'border-white ring-2 ring-violet-400'
                                : 'border-white/20'
                            )}
                          />
                        );
                      })}
                      <label
                        title="Custom Banner Color"
                        className="ml-1 inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-violet-500/25 bg-[#191528] px-2 py-1 text-[11px] font-medium text-zinc-300 hover:border-violet-400"
                      >
                        <input
                          type="color"
                          value={
                            bannerColorPreview.startsWith('#') &&
                            bannerColorPreview.length === 7
                              ? bannerColorPreview
                              : '#5865F2'
                          }
                          onChange={(e) => {
                            setBannerColorPreview(e.target.value);
                            setBannerPreviewUrl(undefined);
                          }}
                          className="h-4 w-4 cursor-pointer rounded border-0 bg-transparent p-0"
                        />
                        <span>Custom</span>
                      </label>
                      {bannerColorPreview.startsWith('#') &&
                        bannerColorPreview !== currentUser.bannerColor &&
                        !bannerPreviewUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              void handleSelectBannerColor(bannerColorPreview)
                            }
                            className="rounded-lg bg-violet-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-violet-500"
                          >
                            Apply
                          </button>
                        )}
                    </div>

                    <div className="mt-3">
                      <label className="mb-1 block text-[11px] font-medium text-zinc-400">
                        Banner Image URL (optional)
                      </label>
                      <input
                        type="url"
                        value={bannerPreviewUrl ?? ''}
                        onChange={(e) => setBannerPreviewUrl(e.target.value || undefined)}
                        placeholder="https://example.com/banner.jpg"
                        className="w-full rounded-xl border border-violet-500/20 bg-[#0d0b14] px-3 py-1.5 text-xs text-white placeholder:text-zinc-500 focus:border-violet-400 focus:outline-none"
                      />
                      <p className="mt-1.5 text-[11px] leading-snug text-[#c77dff]/90">
                        Recommended size: 600 × 240 px (or 1200 × 480 px HD) • Aspect Ratio: 5:2 • JPG, PNG, WebP, or GIF
                      </p>
                      <p className="mt-0.5 text-[10px] leading-snug text-zinc-400">
                        Keep important text centered — the circular avatar overlaps the bottom-left corner.
                      </p>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <input
                        ref={bannerInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/gif"
                        onChange={(e) => void handleBannerSelected(e)}
                        className="hidden"
                      />
                      <button
                        type="button"
                        disabled={uploadingBanner}
                        onClick={() => bannerInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#9D4EDD]/45 bg-[#9D4EDD]/20 px-3 py-1.5 text-xs font-semibold text-purple-100 transition hover:bg-[#9D4EDD]/35 disabled:opacity-60"
                      >
                        {uploadingBanner ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <ImagePlus className="h-3.5 w-3.5" />
                        )}
                        Upload from Gallery
                      </button>
                      {bannerPreviewUrl && (
                        <button
                          type="button"
                          disabled={uploadingBanner}
                          onClick={() => void handleRemoveBanner()}
                          className="inline-flex items-center gap-1 rounded-xl border border-zinc-700 bg-[#171326] px-2.5 py-1.5 text-xs font-medium text-zinc-300 hover:border-rose-500/40 hover:text-rose-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Reset
                        </button>
                      )}
                    </div>
                  </div>

                  {currentUser.email && (
                    <p className="mb-3 text-xs text-zinc-400">
                      Signed in as <span className="text-zinc-200">{currentUser.email}</span>
                    </p>
                  )}

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-zinc-400">
                        Display Name
                      </label>
                      <input
                        type="text"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        className="w-full rounded-xl border border-violet-500/20 bg-[#0d0b14] px-3 py-2 text-sm text-white focus:border-violet-400 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-zinc-400">
                        Username
                      </label>
                      <input
                        type="text"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        className="w-full rounded-xl border border-violet-500/20 bg-[#0d0b14] px-3 py-2 text-sm text-white focus:border-violet-400 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-zinc-400">
                        Custom Status
                      </label>
                      <input
                        type="text"
                        value={customStatus}
                        onChange={(e) => setCustomStatus(e.target.value)}
                        placeholder="What are you up to?"
                        className="w-full rounded-xl border border-violet-500/20 bg-[#0d0b14] px-3 py-2 text-sm text-white focus:border-violet-400 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-zinc-400">
                        Public Game UID (optional)
                      </label>
                      <input
                        type="text"
                        maxLength={64}
                        value={publicGameUid}
                        onChange={(e) => setPublicGameUid(e.target.value)}
                        placeholder="e.g. FF: 184920142 • BGMI: 519204"
                        className="w-full rounded-xl border border-violet-500/20 bg-[#0d0b14] px-3 py-2 text-sm text-white placeholder:text-zinc-500 focus:border-violet-400 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="mt-3">
                    <div className="mb-1 flex items-center justify-between">
                      <label className="block text-xs font-medium text-zinc-400">Bio</label>
                      <span className="text-[10px] text-zinc-500">{bio.length}/160</span>
                    </div>
                    <textarea
                      rows={2}
                      maxLength={160}
                      value={bio}
                      onChange={(e) => setBio(e.target.value.slice(0, 160))}
                      placeholder="Favorite games, squad role, or short tagline..."
                      className="w-full rounded-xl border border-violet-500/20 bg-[#0d0b14] px-3 py-2 text-sm text-white focus:border-violet-400 focus:outline-none"
                    />
                  </div>

                  <div className="mt-4 flex justify-end">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleSaveProfile}
                      className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 px-4 py-2 text-xs font-semibold text-white hover:brightness-110 disabled:opacity-60"
                    >
                      {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      Save Profile
                    </button>
                  </div>
                </div>

                {/* QR Login Approval on Phone / Web */}
                {isSupabaseSession && (
                  <div className="border-t border-violet-500/15 bg-[#151122] px-5 py-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-violet-500/20 text-violet-300">
                          <QrCode className="h-4 w-4" />
                        </div>
                        <div>
                          <p className="text-xs font-semibold text-white">
                            QR Code Device Login
                          </p>
                          <p className="text-[11px] text-zinc-400">
                            Approve a QR code shown on another computer or browser
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (qrPanelOpen) {
                            stopQrCameraScanner();
                            setQrPanelOpen(false);
                          } else {
                            setQrPanelOpen(true);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-violet-500/30 bg-violet-600/20 px-3 py-1.5 text-xs font-semibold text-violet-200 transition hover:bg-violet-600/35"
                      >
                        <ScanLine className="h-3.5 w-3.5" />
                        {qrPanelOpen ? 'Close QR Tool' : 'Scan / Approve QR Login'}
                      </button>
                    </div>

                    {qrPanelOpen && (
                      <div className="mt-3 space-y-3 rounded-xl border border-violet-500/20 bg-[#100d1b] p-3.5">
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              qrScanningCam
                                ? stopQrCameraScanner()
                                : void handleStartQrCameraScan()
                            }
                            className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-500"
                          >
                            <Camera className="h-3.5 w-3.5" />
                            {qrScanningCam ? 'Stop Camera' : 'Scan with Camera'}
                          </button>
                        </div>

                        {qrScanningCam && (
                          <div className="overflow-hidden rounded-xl border border-violet-500/30 bg-black">
                            <video
                              ref={qrVideoRef}
                              autoPlay
                              playsInline
                              muted
                              className="max-h-48 w-full object-cover"
                            />
                          </div>
                        )}

                        <div className="flex flex-col gap-2 sm:flex-row">
                          <input
                            type="text"
                            value={qrInput}
                            onChange={(e) => setQrInput(e.target.value)}
                            placeholder="Or paste QR link / token (e.g. https://.../?qr_token=...)"
                            className="flex-1 rounded-xl border border-violet-500/20 bg-[#0d0b14] px-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:border-violet-400 focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              setSaveError(null);
                              const token = extractQrTokenFromInput(qrInput);
                              if (!token) {
                                setSaveError('Please enter a valid QR login URL or token.');
                                return;
                              }
                              setQrPendingConfirmToken(token);
                            }}
                            className="rounded-xl border border-violet-500/30 bg-[#1d1830] px-3.5 py-2 text-xs font-semibold text-violet-200 hover:bg-violet-600/30"
                          >
                            Verify Code
                          </button>
                        </div>

                        {qrPendingConfirmToken && (
                          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3">
                            <p className="text-xs font-semibold text-white">
                              Log in to MyChat on another device?
                            </p>
                            <p className="mt-0.5 text-[11px] text-amber-200/90">
                              Only approve if you scanned or requested this QR code yourself.
                            </p>
                            <div className="mt-2.5 flex gap-2">
                              <button
                                type="button"
                                disabled={qrApproving}
                                onClick={() => void handleConfirmQrApproval()}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-60"
                              >
                                {qrApproving && (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                )}
                                Yes, Log In Device
                              </button>
                              <button
                                type="button"
                                onClick={() => setQrPendingConfirmToken(null)}
                                className="rounded-lg bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-700"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
              );
            })()}

            {tab === 'privacy' && (
              <div className="space-y-3">
                {(
                  [
                    [
                      'showOnlineStatus',
                      'Show Online Presence',
                      'Allow friends and server members to see when you are online.',
                    ],
                    [
                      'allowDMsFromServerMembers',
                      'Allow Direct Messages from Server Members',
                      'Disable to only receive DMs from accepted friends.',
                    ],
                    [
                      'friendRequestsFromEveryone',
                      'Accept Friend Requests from Anyone',
                      'Control who can send you incoming friend requests.',
                    ],
                  ] as const
                ).map(([key, title, desc]) => (
                  <label
                    key={key}
                    className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-violet-500/15 bg-[#181426] p-4"
                  >
                    <div>
                      <p className="text-sm font-semibold text-white">{title}</p>
                      <p className="text-xs text-zinc-400">{desc}</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={settings[key]}
                      onChange={(e) => void handleToggleSetting({ [key]: e.target.checked })}
                      className="h-4 w-4 accent-violet-500"
                    />
                  </label>
                ))}
              </div>
            )}

            {tab === 'notifications' && (
              <div className="space-y-3">
                {/* System & Android Notification Permission + Mode Card */}
                <div className="rounded-2xl border border-[#9D4EDD]/40 bg-[#1E1B2E] p-4 shadow-lg">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <BellRing className="h-4 w-4 text-[#c77dff]" />
                        <p className="text-sm font-bold text-white">
                          System &amp; Phone Notifications
                        </p>
                      </div>
                      <p className="mt-1 text-xs text-zinc-300">
                        Receive alerts in your Android notification panel or desktop tray for DMs, @mentions, Squad Pings &amp; bot updates.
                      </p>
                    </div>

                    <span
                      className={cn(
                        'shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-bold',
                        effectiveNotifPerm === 'granted'
                          ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                          : effectiveNotifPerm === 'denied'
                            ? 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                            : 'border-[#9D4EDD]/60 bg-[#9D4EDD]/25 text-[#e0aaff]'
                      )}
                    >
                      {effectiveNotifPerm === 'granted'
                        ? 'Enabled'
                        : effectiveNotifPerm === 'denied'
                          ? 'Blocked'
                          : effectiveNotifPerm === 'default'
                            ? 'Tap to Enable'
                            : 'Unsupported'}
                    </span>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={notifBusy}
                      onClick={() => void handleRequestNotifications()}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition disabled:opacity-60',
                        effectiveNotifPerm === 'granted'
                          ? 'border border-emerald-500/35 bg-[#121218] text-emerald-300 hover:bg-emerald-500/10'
                          : 'bg-[#9D4EDD] text-white shadow-[0_0_16px_rgba(157,78,221,0.45)] hover:brightness-110'
                      )}
                    >
                      {effectiveNotifPerm === 'granted' ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <Bell className="h-3.5 w-3.5" />
                      )}
                      {effectiveNotifPerm === 'granted'
                        ? 'Notifications Enabled'
                        : 'Enable Notifications'}
                    </button>

                    <button
                      type="button"
                      disabled={notifBusy}
                      onClick={() => void handleSendTestNotification()}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#9D4EDD]/40 bg-[#121218] px-3 py-2 text-xs font-semibold text-purple-200 transition hover:border-[#9D4EDD] hover:text-white disabled:opacity-60"
                    >
                      <Send className="h-3.5 w-3.5 text-[#c77dff]" />
                      Send Test Notification
                    </button>
                  </div>

                  {/* Per-User Notification Mode Toggle */}
                  <div className="mt-3.5 border-t border-violet-500/15 pt-3">
                    <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                      Notify Me For
                    </p>
                    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                      {(
                        [
                          ['all', 'All Messages', Bell],
                          ['mentions', 'Mentions & Events Only', Sparkles],
                          ['muted', 'Muted', BellOff],
                        ] as const
                      ).map(([modeKey, label, Icon]) => {
                        const active = effectiveNotifMode === modeKey;
                        return (
                          <button
                            key={modeKey}
                            type="button"
                            onClick={() => handleSelectNotifMode(modeKey)}
                            className={cn(
                              'flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-semibold transition',
                              active
                                ? 'border-[#9D4EDD] bg-[#9D4EDD]/25 text-white shadow-[0_0_12px_rgba(157,78,221,0.3)]'
                                : 'border-violet-500/20 bg-[#121218] text-zinc-400 hover:border-[#9D4EDD]/40 hover:text-zinc-200'
                            )}
                          >
                            <Icon className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">{label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {notifFeedback && (
                    <p className="mt-2.5 text-xs font-medium text-[#e0aaff]">
                      {notifFeedback}
                    </p>
                  )}
                </div>

                {(
                  [
                    [
                      'desktopNotifications',
                      'Desktop Notifications',
                      'Show alerts for new DMs and @mentions.',
                    ],
                    [
                      'soundEffects',
                      'Message & Voice Sound Effects',
                      'Play subtle chimes when joining rooms or receiving messages.',
                    ],
                    [
                      'mentionBadges',
                      'Unread Mention Badges',
                      'Display unread counters on servers and DMs.',
                    ],
                    [
                      'noiseSuppression',
                      'Voice Noise Suppression',
                      'Filter background mic noise during calls.',
                    ],
                  ] as const
                ).map(([key, title, desc]) => (
                  <label
                    key={key}
                    className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-violet-500/15 bg-[#181426] p-4"
                  >
                    <div>
                      <p className="text-sm font-semibold text-white">{title}</p>
                      <p className="text-xs text-zinc-400">{desc}</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={settings[key]}
                      onChange={(e) => void handleToggleSetting({ [key]: e.target.checked })}
                      className="h-4 w-4 accent-violet-500"
                    />
                  </label>
                ))}
              </div>
            )}

            {tab === 'appearance' && (
              <div className="space-y-4">
                <div className="rounded-xl border border-violet-500/15 bg-[#181426] p-4">
                  <p className="text-sm font-semibold text-white">Message Density</p>
                  <p className="mb-3 text-xs text-zinc-400">
                    Switch between cozy spacing and compact chat rows.
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void handleToggleSetting({ compactMode: false })}
                      className={cn(
                        'rounded-xl px-4 py-2 text-xs font-semibold transition',
                        !settings.compactMode
                          ? 'bg-violet-600 text-white'
                          : 'bg-[#0d0b14] text-zinc-400'
                      )}
                    >
                      Cozy
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggleSetting({ compactMode: true })}
                      className={cn(
                        'rounded-xl px-4 py-2 text-xs font-semibold transition',
                        settings.compactMode
                          ? 'bg-violet-600 text-white'
                          : 'bg-[#0d0b14] text-zinc-400'
                      )}
                    >
                      Compact
                    </button>
                  </div>
                </div>

                <div className="rounded-xl border border-violet-500/15 bg-[#181426] p-4">
                  <p className="text-sm font-semibold text-white">Theme Accent</p>
                  <p className="mb-3 text-xs text-zinc-400">
                    Choose your preferred purple/violet accent palette.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {(
                      [
                        ['violet', 'Royal Violet'],
                        ['fuchsia', 'Electric Fuchsia'],
                        ['indigo', 'Deep Indigo'],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => void handleToggleSetting({ themeAccent: key })}
                        className={cn(
                          'rounded-xl px-3.5 py-2 text-xs font-semibold transition',
                          settings.themeAccent === key
                            ? 'bg-violet-600 text-white'
                            : 'bg-[#0d0b14] text-zinc-400 hover:text-zinc-200'
                        )}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl border border-violet-500/15 bg-[#181426] p-4">
                  <p className="text-sm font-semibold text-white">Avatar Gradient Preset</p>
                  <p className="mb-3 text-xs text-zinc-400">
                    Customize your profile avatar gradient.
                  </p>
                  <div className="flex flex-wrap gap-2.5">
                    {[
                      'from-violet-500 to-fuchsia-500',
                      'from-purple-600 to-indigo-500',
                      'from-fuchsia-500 to-pink-500',
                      'from-indigo-500 to-cyan-500',
                    ].map((grad) => (
                      <button
                        key={grad}
                        type="button"
                        onClick={() => void onUpdateProfile({ avatarColor: grad })}
                        className={cn(
                          'h-9 w-9 rounded-full bg-gradient-to-br transition',
                          grad,
                          currentUser.avatarColor === grad &&
                            'ring-2 ring-white ring-offset-2 ring-offset-[#181426]'
                        )}
                      />
                    ))}
                  </div>
                </div>
              </div>
            )}

            {tab === 'voice' && (
              <VoiceSettingsTab
                noiseSuppressionSetting={settings.noiseSuppression}
                onToggleSetting={(patch) => handleToggleSetting(patch)}
              />
            )}

            {tab === 'keybinds' && <KeybindsSettingsTab />}

            {tab === 'devices' && (
              <DevicesSessionsTab
                isSupabaseSession={isSupabaseSession}
                sessionLastSignInAt={sessionLastSignInAt}
                onOpenQrApproval={() => {
                  setTab('account');
                  setQrPanelOpen(true);
                }}
              />
            )}

            {tab === 'language' && <LanguageRegionTab />}

            {tab === 'about' && <AboutSettingsTab />}
          </div>
        </div>
      </div>
    </div>
  );
}
