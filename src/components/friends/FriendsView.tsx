import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import jsQR from 'jsqr';
import { QRCodeCanvas } from 'qrcode.react';
import {
  Ban,
  Camera,
  Check,
  Copy,
  Download,
  Loader2,
  MessageSquare,
  Phone,
  QrCode,
  ScanLine,
  Share2,
  UserMinus,
  UserPlus,
  X,
} from 'lucide-react';
import type { FriendRelation, UserProfile } from '../../types';
import {
  buildFriendInviteUrl,
  extractAddFriendTarget,
} from '../../utils/friendInvite';
import { getRoleUsernameClass, RoleBadge } from '../common/RoleBadge';
import { UserAvatar } from '../common/UserAvatar';
import { cn } from '../../lib/cn';

type FriendTab = 'online' | 'all' | 'pending' | 'blocked' | 'add';
type AddSubPanel = 'none' | 'qr' | 'scan';

interface FriendsViewProps {
  currentUser: UserProfile;
  friends: FriendRelation[];
  usersById: Record<string, UserProfile>;
  isSupabaseSession?: boolean;
  forcedTab?: FriendTab;
  prefilledAddInput?: string | null;
  scanModalOpen?: boolean;
  onScanModalOpenChange?: (open: boolean) => void;
  onAcceptRequest: (userId: string) => Promise<void> | void;
  onRejectOrRemove: (userId: string) => Promise<void> | void;
  onBlockUser: (userId: string) => Promise<void> | void;
  onSendFriendRequest: (username: string) => Promise<string> | string;
  onOpenDm: (userId: string) => Promise<void> | void;
  onCallFriend: (userId: string) => void;
  onViewProfile?: (user: UserProfile) => void;
}

export function FriendsView({
  currentUser,
  friends,
  usersById,
  isSupabaseSession = false,
  forcedTab,
  prefilledAddInput,
  scanModalOpen,
  onScanModalOpenChange,
  onAcceptRequest,
  onRejectOrRemove,
  onBlockUser,
  onSendFriendRequest,
  onOpenDm,
  onCallFriend,
  onViewProfile,
}: FriendsViewProps) {
  const [tab, setTab] = useState<FriendTab>(forcedTab ?? 'online');
  const [addInput, setAddInput] = useState(prefilledAddInput ?? '');
  const [addSubPanel, setAddSubPanel] = useState<AddSubPanel>('none');
  const [submitting, setSubmitting] = useState(false);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [linkCopiedToast, setLinkCopiedToast] = useState<string | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState(false);

  const qrCanvasWrapperRef = useRef<HTMLDivElement | null>(null);
  const scanVideoRef = useRef<HTMLVideoElement | null>(null);
  const scanCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const scanStreamRef = useRef<MediaStream | null>(null);
  const scanLoopTimerRef = useRef<number | null>(null);
  const copyToastTimerRef = useRef<number | null>(null);

  const inviteIdentifier = currentUser.username || currentUser.id;
  const inviteUrl = useMemo(
    () => buildFriendInviteUrl(inviteIdentifier),
    [inviteIdentifier]
  );

  useEffect(() => {
    if (forcedTab) {
      setTab(forcedTab);
    }
  }, [forcedTab]);

  useEffect(() => {
    if (prefilledAddInput) {
      setAddInput(prefilledAddInput);
      setTab('add');
    }
  }, [prefilledAddInput]);

  // Allow parent Back button handler to close the QR scanner cleanly
  useEffect(() => {
    if (scanModalOpen === false && addSubPanel === 'scan') {
      setAddSubPanel('none');
    }
  }, [scanModalOpen, addSubPanel]);

  const stopCameraScanner = useCallback(() => {
    if (scanLoopTimerRef.current !== null) {
      window.clearTimeout(scanLoopTimerRef.current);
      scanLoopTimerRef.current = null;
    }
    if (scanStreamRef.current) {
      scanStreamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // Ignore track stop errors
        }
      });
      scanStreamRef.current = null;
    }
    if (scanVideoRef.current) {
      scanVideoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCameraScanner();
      if (copyToastTimerRef.current !== null) {
        window.clearTimeout(copyToastTimerRef.current);
      }
    };
  }, [stopCameraScanner]);

  useEffect(() => {
    if (tab !== 'add' || addSubPanel !== 'scan') {
      stopCameraScanner();
    }
  }, [tab, addSubPanel, stopCameraScanner]);

  const showCopyToast = (msg: string) => {
    setLinkCopiedToast(msg);
    if (copyToastTimerRef.current !== null) {
      window.clearTimeout(copyToastTimerRef.current);
    }
    copyToastTimerRef.current = window.setTimeout(() => {
      setLinkCopiedToast(null);
      copyToastTimerRef.current = null;
    }, 2000);
  };

  const acceptedFriends = friends.filter((f) => f.state === 'friend');
  const onlineFriends = acceptedFriends.filter(
    (f) => usersById[f.userId] && usersById[f.userId].status !== 'offline'
  );
  const pendingRequests = friends.filter(
    (f) => f.state === 'incoming' || f.state === 'outgoing'
  );
  const blockedUsers = friends.filter((f) => f.state === 'blocked');

  const sendRequestForTarget = useCallback(
    async (rawTarget: string) => {
      const cleaned = rawTarget.trim().replace(/^@/, '');
      if (!cleaned) return;
      setSubmitting(true);
      setFeedback(null);
      setActionError(null);
      try {
        const result = await onSendFriendRequest(cleaned);
        setFeedback(result);
        setAddInput('');
      } catch (err) {
        setActionError(
          err instanceof Error ? err.message : 'Unable to send friend request.'
        );
      } finally {
        setSubmitting(false);
      }
    },
    [onSendFriendRequest]
  );

  const handleAddSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!addInput.trim()) return;
    const parsedTarget = extractAddFriendTarget(addInput) ?? addInput.trim();
    await sendRequestForTarget(parsedTarget);
  };

  const handleCopyInviteLink = async () => {
    setActionError(null);
    try {
      await navigator.clipboard.writeText(inviteUrl);
      showCopyToast('Link Copied!');
    } catch {
      setActionError('Unable to copy link automatically — copy your QR link below.');
    }
  };

  const handleShareInvite = async () => {
    setActionError(null);
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `Add ${currentUser.displayName} on MyChat`,
          text: `Hey! Add me on MyChat (@${currentUser.username}):`,
          url: inviteUrl,
        });
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        // Fallback to clipboard below on unsupported share desktop contexts
      }
    }

    try {
      await navigator.clipboard.writeText(
        `Add me on MyChat (@${currentUser.username}): ${inviteUrl}`
      );
      showCopyToast('Link Copied!');
    } catch {
      setActionError('Unable to share invite automatically.');
    }
  };

  const handleDownloadQr = () => {
    const canvas = qrCanvasWrapperRef.current?.querySelector('canvas');
    if (!canvas) return;
    try {
      const dataUrl = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `mychat-friend-qr-${currentUser.username || 'invite'}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      showCopyToast('QR Downloaded!');
    } catch {
      setActionError('Unable to download QR image on this browser.');
    }
  };

  const closeScanPanel = useCallback(() => {
    stopCameraScanner();
    setAddSubPanel('none');
    setScanError(null);
    onScanModalOpenChange?.(false);
  }, [onScanModalOpenChange, stopCameraScanner]);

  const startQrScanner = useCallback(async () => {
    stopCameraScanner();
    setScanError(null);
    setActionError(null);
    setFeedback(null);
    setAddSubPanel('scan');
    onScanModalOpenChange?.(true);

    if (!navigator.mediaDevices?.getUserMedia) {
      setScanError(
        'Camera access is unavailable in this browser. Paste a friend invite link above instead.'
      );
      return;
    }

    let stream: MediaStream;
    try {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
      } catch (envErr) {
        if (
          envErr instanceof DOMException &&
          (envErr.name === 'NotAllowedError' ||
            envErr.name === 'PermissionDeniedError')
        ) {
          throw envErr;
        }
        stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: false,
        });
      }
    } catch (err) {
      if (
        err instanceof DOMException &&
        (err.name === 'NotAllowedError' ||
          err.name === 'PermissionDeniedError' ||
          err.name === 'SecurityError')
      ) {
        setScanError(
          'Camera permission denied — allow camera access to scan QR codes'
        );
      } else {
        setScanError(
          err instanceof Error
            ? `Unable to start camera: ${err.message}`
            : 'Camera permission denied — allow camera access to scan QR codes'
        );
      }
      return;
    }

    scanStreamRef.current = stream;
    setCameraActive(true);

    const videoEl = scanVideoRef.current;
    if (videoEl) {
      videoEl.srcObject = stream;
      try {
        await videoEl.play();
      } catch {
        // Auto-play already attributes set on element
      }
    }

    const NativeDetector = (
      window as unknown as {
        BarcodeDetector?: new (opts?: { formats?: string[] }) => {
          detect: (src: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>>;
        };
      }
    ).BarcodeDetector;
    const detector = NativeDetector
      ? new NativeDetector({ formats: ['qr_code'] })
      : null;

    const scanFrame = async () => {
      if (!scanStreamRef.current || !scanVideoRef.current) return;
      const vid = scanVideoRef.current;

      let decodedValue: string | undefined;

      if (vid.readyState >= 2) {
        if (detector) {
          try {
            const found = await detector.detect(vid);
            decodedValue = found[0]?.rawValue;
          } catch {
            // Fall through to jsQR canvas decode
          }
        }

        if (!decodedValue && vid.videoWidth > 0 && vid.videoHeight > 0) {
          let canvas = scanCanvasRef.current;
          if (!canvas) {
            canvas = document.createElement('canvas');
            scanCanvasRef.current = canvas;
          }
          const maxSide = 640;
          const scale = Math.min(1, maxSide / Math.max(vid.videoWidth, vid.videoHeight));
          const w = Math.max(1, Math.floor(vid.videoWidth * scale));
          const h = Math.max(1, Math.floor(vid.videoHeight * scale));
          if (canvas.width !== w || canvas.height !== h) {
            canvas.width = w;
            canvas.height = h;
          }
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (ctx) {
            ctx.drawImage(vid, 0, 0, w, h);
            const imgData = ctx.getImageData(0, 0, w, h);
            const qrResult = jsQR(imgData.data, w, h, {
              inversionAttempts: 'dontInvert',
            });
            decodedValue = qrResult?.data;
          }
        }
      }

      if (decodedValue) {
        const friendTarget = extractAddFriendTarget(decodedValue);
        if (friendTarget) {
          stopCameraScanner();
          setAddSubPanel('none');
          onScanModalOpenChange?.(false);
          setAddInput(friendTarget);
          await sendRequestForTarget(friendTarget);
          return;
        }
        setScanError(
          'Scanned a QR code, but it does not look like a MyChat friend invite.'
        );
      }

      if (scanStreamRef.current) {
        scanLoopTimerRef.current = window.setTimeout(() => {
          void scanFrame();
        }, 280);
      }
    };

    scanLoopTimerRef.current = window.setTimeout(() => {
      void scanFrame();
    }, 300);
  }, [
    onScanModalOpenChange,
    sendRequestForTarget,
    stopCameraScanner,
  ]);

  const runUserAction = async (userId: string, fn: () => Promise<void> | void) => {
    setBusyUserId(userId);
    setActionError(null);
    try {
      await fn();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusyUserId(null);
    }
  };

  const renderUserRow = (relation: FriendRelation) => {
    const user = usersById[relation.userId];
    if (!user) return null;
    const isBusy = busyUserId === user.id;

    return (
      <div
        key={relation.userId}
        className="flex items-center justify-between gap-3 rounded-2xl border border-violet-500/15 bg-[#1b172b]/80 px-4 py-3 transition hover:border-violet-500/35"
      >
        <div className="flex min-w-0 items-center gap-3">
          {onViewProfile ? (
            <button
              type="button"
              onClick={() => onViewProfile(user)}
              className="shrink-0 rounded-full"
            >
              <UserAvatar user={user} size="md" />
            </button>
          ) : (
            <UserAvatar user={user} size="md" />
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              {onViewProfile ? (
                <button
                  type="button"
                  onClick={() => onViewProfile(user)}
                  className={cn(
                    'truncate text-sm font-semibold hover:underline',
                    getRoleUsernameClass(user.role)
                  )}
                >
                  {user.displayName}
                </button>
              ) : (
                <span
                  className={cn(
                    'truncate text-sm font-semibold',
                    getRoleUsernameClass(user.role)
                  )}
                >
                  {user.displayName}
                </span>
              )}
              <RoleBadge role={user.role} />
              <span className="text-xs text-zinc-500">@{user.username}</span>
            </div>
            <p className="truncate text-xs text-zinc-400">
              {relation.state === 'incoming'
                ? 'Incoming friend request'
                : relation.state === 'outgoing'
                  ? 'Outgoing friend request'
                  : relation.state === 'blocked'
                    ? 'Blocked user'
                    : user.customStatus || user.status}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {isBusy ? (
            <Loader2 className="h-4 w-4 animate-spin text-violet-400" />
          ) : (
            <>
              {relation.state === 'friend' && (
                <>
                  <button
                    type="button"
                    onClick={() => void runUserAction(user.id, () => onOpenDm(user.id))}
                    title="Message"
                    className="rounded-xl bg-[#12101a] p-2 text-zinc-300 transition hover:bg-violet-600 hover:text-white"
                  >
                    <MessageSquare className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onCallFriend(user.id)}
                    title="Voice Call"
                    className="rounded-xl bg-[#12101a] p-2 text-zinc-300 transition hover:bg-violet-600 hover:text-white"
                  >
                    <Phone className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void runUserAction(user.id, () => onRejectOrRemove(user.id))}
                    title="Remove Friend"
                    className="rounded-xl bg-[#12101a] p-2 text-zinc-400 transition hover:bg-zinc-700 hover:text-white"
                  >
                    <UserMinus className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void runUserAction(user.id, () => onBlockUser(user.id))}
                    title="Block User"
                    className="rounded-xl bg-[#12101a] p-2 text-zinc-400 transition hover:bg-rose-500/20 hover:text-rose-300"
                  >
                    <Ban className="h-4 w-4" />
                  </button>
                </>
              )}

              {relation.state === 'incoming' && (
                <>
                  <button
                    type="button"
                    onClick={() => void runUserAction(user.id, () => onAcceptRequest(user.id))}
                    title="Accept Request"
                    className="rounded-xl bg-emerald-500/20 p-2 text-emerald-300 transition hover:bg-emerald-500 hover:text-white"
                  >
                    <Check className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void runUserAction(user.id, () => onRejectOrRemove(user.id))}
                    title="Decline Request"
                    className="rounded-xl bg-rose-500/15 p-2 text-rose-300 transition hover:bg-rose-500 hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </>
              )}

              {relation.state === 'outgoing' && (
                <button
                  type="button"
                  onClick={() => void runUserAction(user.id, () => onRejectOrRemove(user.id))}
                  className="rounded-xl bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:bg-rose-500/20 hover:text-rose-300"
                >
                  Cancel
                </button>
              )}

              {relation.state === 'blocked' && (
                <button
                  type="button"
                  onClick={() => void runUserAction(user.id, () => onRejectOrRemove(user.id))}
                  className="rounded-xl bg-violet-500/15 px-3 py-1.5 text-xs font-medium text-violet-200 hover:bg-violet-600 hover:text-white"
                >
                  Unblock
                </button>
              )}
            </>
          )}
        </div>
      </div>
    );
  };

  const activeList =
    tab === 'online'
      ? onlineFriends
      : tab === 'all'
        ? acceptedFriends
        : tab === 'pending'
          ? pendingRequests
          : blockedUsers;

  return (
    <div className="flex flex-1 flex-col overflow-hidden bg-[#121218] p-3.5 sm:p-5">
      <div className="mb-4 flex flex-wrap items-center gap-2 border-b border-violet-500/15 pb-3.5">
        {(
          [
            ['online', `Online (${onlineFriends.length})`],
            ['all', `All (${acceptedFriends.length})`],
            ['pending', `Pending (${pendingRequests.length})`],
            ['blocked', `Blocked (${blockedUsers.length})`],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => {
              closeScanPanel();
              setTab(key);
            }}
            className={cn(
              'rounded-xl px-3 py-1.5 text-xs font-semibold transition',
              tab === key
                ? 'border border-[#9D4EDD]/60 bg-[#9D4EDD]/25 text-white'
                : 'text-zinc-400 hover:bg-[#1E1B2E] hover:text-zinc-100'
            )}
          >
            {label}
          </button>
        ))}

        <button
          type="button"
          onClick={() => setTab('add')}
          className={cn(
            'ml-auto inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition',
            tab === 'add'
              ? 'bg-[#9D4EDD] text-white shadow-[0_0_16px_rgba(157,78,221,0.5)]'
              : 'bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30'
          )}
        >
          <UserPlus className="h-3.5 w-3.5" />
          Add Friend
        </button>
      </div>

      {actionError && (
        <div className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-200">
          {actionError}
        </div>
      )}

      {tab === 'add' ? (
        <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
          <div className="w-full max-w-2xl space-y-4">
            {/* Add by Username Card */}
            <div className="rounded-2xl border border-[#9D4EDD]/30 bg-[#1E1B2E] p-4 shadow-xl sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-white">Add Friend</h3>
                  <p className="mt-0.5 text-xs text-zinc-400">
                    {isSupabaseSession
                      ? 'Enter a MyChat username, paste an invite link, or use QR & quick share below.'
                      : 'Enter a preview username (try mira.sound or orion_labs).'}
                  </p>
                </div>

                {linkCopiedToast && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/45 bg-emerald-500/20 px-3 py-1 text-[11px] font-bold text-emerald-200 shadow-[0_0_14px_rgba(16,185,129,0.35)]">
                    <Check className="h-3.5 w-3.5 text-emerald-300" />
                    {linkCopiedToast}
                  </span>
                )}
              </div>

              <form onSubmit={handleAddSubmit} className="mt-4 flex flex-col gap-2.5 sm:flex-row">
                <input
                  type="text"
                  value={addInput}
                  onChange={(e) => setAddInput(e.target.value)}
                  placeholder="Enter username or paste friend link..."
                  className="min-w-0 flex-1 rounded-xl border border-[#9D4EDD]/35 bg-[#121218] px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-[#9D4EDD] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#9D4EDD] px-5 py-2.5 text-sm font-bold text-white shadow-[0_0_18px_rgba(157,78,221,0.45)] transition hover:brightness-110 disabled:opacity-60"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  Send Request
                </button>
              </form>

              {feedback && (
                <p className="mt-3 rounded-xl border border-[#9D4EDD]/40 bg-[#121218] px-3.5 py-2 text-xs text-purple-200">
                  {feedback}
                </p>
              )}

              {/* Quick Invite & QR Action Row */}
              <div className="mt-4 grid grid-cols-2 gap-2 border-t border-violet-500/15 pt-4 sm:grid-cols-4">
                <button
                  type="button"
                  onClick={() => void handleCopyInviteLink()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#9D4EDD]/35 bg-[#121218] px-3 py-2 text-xs font-semibold text-zinc-100 transition hover:border-[#9D4EDD] hover:bg-[#9D4EDD]/15"
                >
                  <Copy className="h-3.5 w-3.5 text-[#c77dff]" />
                  <span>Copy Link</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleShareInvite()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#9D4EDD]/35 bg-[#121218] px-3 py-2 text-xs font-semibold text-zinc-100 transition hover:border-[#9D4EDD] hover:bg-[#9D4EDD]/15"
                >
                  <Share2 className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Share Invite</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (addSubPanel === 'scan') closeScanPanel();
                    setAddSubPanel((prev) => (prev === 'qr' ? 'none' : 'qr'));
                  }}
                  className={cn(
                    'inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition',
                    addSubPanel === 'qr'
                      ? 'border-[#9D4EDD] bg-[#9D4EDD] text-white shadow-[0_0_14px_rgba(157,78,221,0.5)]'
                      : 'border-[#9D4EDD]/35 bg-[#121218] text-zinc-100 hover:border-[#9D4EDD] hover:bg-[#9D4EDD]/15'
                  )}
                >
                  <QrCode className="h-3.5 w-3.5" />
                  <span>My QR Code</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (addSubPanel === 'scan') {
                      closeScanPanel();
                    } else {
                      void startQrScanner();
                    }
                  }}
                  className={cn(
                    'inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition',
                    addSubPanel === 'scan'
                      ? 'border-[#9D4EDD] bg-[#9D4EDD] text-white shadow-[0_0_14px_rgba(157,78,221,0.5)]'
                      : 'border-[#9D4EDD]/35 bg-[#121218] text-zinc-100 hover:border-[#9D4EDD] hover:bg-[#9D4EDD]/15'
                  )}
                >
                  <ScanLine className="h-3.5 w-3.5 text-cyan-300" />
                  <span>Scan QR</span>
                </button>
              </div>
            </div>

            {/* Show My QR Card */}
            {addSubPanel === 'qr' && (
              <div className="flex flex-col items-center rounded-2xl border border-[#9D4EDD]/40 bg-[#1E1B2E] p-5 text-center shadow-xl">
                <div className="mb-4 flex w-full items-center justify-between">
                  <div className="flex min-w-0 items-center gap-2.5 text-left">
                    <UserAvatar user={currentUser} size="md" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-white">
                        {currentUser.displayName}
                      </p>
                      <p className="truncate text-xs text-zinc-400">
                        @{currentUser.username} {currentUser.tag}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAddSubPanel('none')}
                    className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white"
                    aria-label="Hide QR code"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div
                  ref={qrCanvasWrapperRef}
                  className="rounded-2xl bg-white p-3 shadow-[0_0_24px_rgba(157,78,221,0.3)]"
                >
                  <QRCodeCanvas
                    value={inviteUrl}
                    size={188}
                    bgColor="#ffffff"
                    fgColor="#121218"
                    level="M"
                    includeMargin
                  />
                </div>

                <p className="mt-3 max-w-full break-all rounded-lg border border-violet-500/20 bg-[#121218] px-3 py-1.5 font-mono text-[11px] text-violet-200">
                  {inviteUrl}
                </p>

                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadQr}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#9D4EDD] px-4 py-2 text-xs font-bold text-white shadow-[0_0_14px_rgba(157,78,221,0.45)] transition hover:brightness-110"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download QR
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopyInviteLink()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#9D4EDD]/40 bg-[#121218] px-4 py-2 text-xs font-semibold text-zinc-200 transition hover:border-[#9D4EDD] hover:text-white"
                  >
                    <Copy className="h-3.5 w-3.5 text-[#c77dff]" />
                    Copy Link
                  </button>
                </div>
              </div>
            )}

            {/* Scan Friend QR Card */}
            {addSubPanel === 'scan' && (
              <div className="rounded-2xl border border-[#9D4EDD]/40 bg-[#1E1B2E] p-4 shadow-xl sm:p-5">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Camera className="h-4 w-4 text-cyan-300" />
                    <h4 className="text-sm font-bold text-white">Scan Friend QR Code</h4>
                  </div>
                  <button
                    type="button"
                    onClick={closeScanPanel}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#121218] px-2.5 py-1 text-xs font-semibold text-zinc-300 hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                    Close
                  </button>
                </div>

                {scanError && (
                  <div className="mb-3 rounded-xl border border-rose-500/35 bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
                    {scanError}
                  </div>
                )}

                <div className="relative mx-auto aspect-square max-h-72 w-full max-w-xs overflow-hidden rounded-2xl border border-[#9D4EDD]/50 bg-[#121218]">
                  <video
                    ref={scanVideoRef}
                    playsInline
                    muted
                    autoPlay
                    className="h-full w-full object-cover"
                  />
                  {!cameraActive && !scanError && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-xs text-zinc-400">
                      <Loader2 className="h-6 w-6 animate-spin text-[#9D4EDD]" />
                      <span>Starting rear camera...</span>
                    </div>
                  )}
                  <div className="pointer-events-none absolute inset-6 rounded-2xl border-2 border-dashed border-[#9D4EDD]/80 shadow-[0_0_0_9999px_rgba(18,18,24,0.35)]" />
                </div>

                <p className="mt-3 text-center text-[11px] text-zinc-400">
                  Point your camera at a friend&apos;s MyChat QR code to send an instant friend request.
                </p>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="flex-1 space-y-2.5 overflow-y-auto pr-1">
          {activeList.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-violet-500/20 p-10 text-center text-sm text-zinc-400">
              No users in this list right now.
            </div>
          ) : (
            activeList.map(renderUserRow)
          )}
        </div>
      )}
    </div>
  );
}
