import { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { QRCodeSVG } from 'qrcode.react';
import {
  Check,
  Clock,
  Laptop,
  Loader2,
  LogOut,
  QrCode,
  RefreshCw,
  ScanLine,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { supabase } from '../../../lib/supabase';
import { createQrLoginSession } from '../../../services/qrLoginService';

interface DevicesSessionsTabProps {
  isSupabaseSession: boolean;
  sessionLastSignInAt?: string;
  onOpenQrApproval: () => void;
}

function detectCurrentDeviceInfo(): {
  isNativeApk: boolean;
  isMobile: boolean;
  osLabel: string;
  clientLabel: string;
} {
  const isNativeApk = Capacitor.isNativePlatform();
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const isMobile = isNativeApk || /Android|iPhone|iPad|iPod|Mobile/i.test(ua);

  let osLabel = 'Desktop OS';
  if (/Android/i.test(ua)) osLabel = 'Android';
  else if (/iPhone|iPad|iPod/i.test(ua)) osLabel = 'iOS';
  else if (/Windows/i.test(ua)) osLabel = 'Windows';
  else if (/Mac OS X|Macintosh/i.test(ua)) osLabel = 'macOS';
  else if (/Linux/i.test(ua)) osLabel = 'Linux';

  let clientLabel = 'Web Browser';
  if (isNativeApk) clientLabel = 'MyChat Android APK';
  else if (/Edg\//i.test(ua)) clientLabel = 'Microsoft Edge';
  else if (/Chrome\//i.test(ua)) clientLabel = 'Google Chrome';
  else if (/Firefox\//i.test(ua)) clientLabel = 'Mozilla Firefox';
  else if (/Safari\//i.test(ua)) clientLabel = 'Safari';

  return { isNativeApk, isMobile, osLabel, clientLabel };
}

export function DevicesSessionsTab({
  isSupabaseSession,
  sessionLastSignInAt,
  onOpenQrApproval,
}: DevicesSessionsTabProps) {
  const device = detectCurrentDeviceInfo();
  const [signingOutOthers, setSigningOutOthers] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [qrUrl, setQrUrl] = useState<string | null>(null);
  const [qrLoading, setQrLoading] = useState(false);

  const lastActiveText = sessionLastSignInAt
    ? new Date(sessionLastSignInAt).toLocaleString([], {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      })
    : 'Active right now';

  const generateQrPreview = async () => {
    setErrorMessage(null);
    setQrLoading(true);
    try {
      const origin =
        typeof window !== 'undefined' && window.location.origin.startsWith('http')
          ? window.location.origin
          : 'https://mychat-rosy-pi.vercel.app';

      if (isSupabaseSession && supabase) {
        const { sessionToken } = await createQrLoginSession();
        setQrUrl(`${origin}/?qr_token=${sessionToken}`);
      } else {
        setQrUrl(`${origin}/?qr_token=preview-demo-token`);
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to generate QR login preview.'
      );
    } finally {
      setQrLoading(false);
    }
  };

  useEffect(() => {
    void generateQrPreview();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSignOutAllOtherDevices = async () => {
    setErrorMessage(null);
    setStatusMessage(null);
    if (!isSupabaseSession || !supabase) {
      setStatusMessage(
        'Local UI Preview mode is active — no remote sessions to sign out.'
      );
      return;
    }

    setSigningOutOthers(true);
    try {
      const { error } = await supabase.auth.signOut({ scope: 'others' });
      if (error) throw new Error(error.message);
      setStatusMessage('Signed out of all other browsers and devices.');
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to sign out other devices right now.'
      );
    } finally {
      setSigningOutOthers(false);
    }
  };

  return (
    <div className="space-y-4">
      {errorMessage && (
        <div className="rounded-xl border border-rose-500/35 bg-rose-500/15 px-3.5 py-2.5 text-xs text-rose-200">
          {errorMessage}
        </div>
      )}
      {statusMessage && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/15 px-3.5 py-2.5 text-xs text-emerald-200">
          <Check className="h-4 w-4 text-emerald-400" />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* Current Active Session Card */}
      <div className="rounded-2xl border border-[#9D4EDD]/35 bg-[#1E1B2E] p-4 shadow-lg">
        <div className="mb-3 flex items-center justify-between gap-2">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#c77dff]">
            Current Active Session
          </p>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_6px_#34d399]" />
            Active Now
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-violet-500/20 bg-[#121218] p-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#9D4EDD]/20 text-[#e0aaff]">
              {device.isMobile ? (
                <Smartphone className="h-5 w-5" />
              ) : (
                <Laptop className="h-5 w-5" />
              )}
            </div>
            <div>
              <p className="text-sm font-bold text-white">{device.clientLabel}</p>
              <p className="text-xs text-zinc-400">
                {device.osLabel} • {device.isNativeApk ? 'Native Android App' : 'Web App'}
              </p>
              <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-zinc-500">
                <Clock className="h-3 w-3" />
                Last active: {lastActiveText}
              </p>
            </div>
          </div>

          <span className="inline-flex items-center gap-1 rounded-lg border border-violet-500/25 bg-[#1E1B2E] px-2.5 py-1 text-[11px] font-medium text-zinc-300">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
            Verified Device
          </span>
        </div>

        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-violet-500/15 pt-3">
          <p className="text-xs text-zinc-400">
            Lost a phone or forgot to log out on another PC?
          </p>
          <button
            type="button"
            disabled={signingOutOthers}
            onClick={() => void handleSignOutAllOtherDevices()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/15 px-3.5 py-2 text-xs font-bold text-rose-200 transition hover:bg-rose-500 hover:text-white disabled:opacity-60"
          >
            {signingOutOthers ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <LogOut className="h-3.5 w-3.5" />
            )}
            Sign Out All Other Devices
          </button>
        </div>
      </div>

      {/* Quick QR Code Login Link / Preview */}
      <div className="rounded-2xl border border-violet-500/25 bg-[#1E1B2E] p-4 shadow-lg">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex items-center gap-2">
              <QrCode className="h-4 w-4 text-[#c77dff]" />
              <h4 className="text-sm font-bold text-white">QR Code Quick Login</h4>
            </div>
            <p className="text-xs leading-relaxed text-zinc-300">
              Scan this live session QR from your phone or open the scanner to approve another desktop login in seconds.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={onOpenQrApproval}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#9D4EDD] px-3 py-1.5 text-xs font-bold text-white shadow-[0_0_14px_rgba(157,78,221,0.4)] transition hover:brightness-110"
              >
                <ScanLine className="h-3.5 w-3.5" />
                Scan / Approve QR Login
              </button>
              <button
                type="button"
                disabled={qrLoading}
                onClick={() => void generateQrPreview()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-violet-500/30 bg-[#121218] px-3 py-1.5 text-xs font-semibold text-purple-200 transition hover:border-[#9D4EDD]"
              >
                <RefreshCw className={qrLoading ? 'h-3.5 w-3.5 animate-spin' : 'h-3.5 w-3.5'} />
                Refresh QR
              </button>
            </div>
          </div>

          <div className="flex shrink-0 flex-col items-center rounded-2xl border border-[#9D4EDD]/40 bg-white p-2.5 shadow-md">
            {qrUrl ? (
              <QRCodeSVG value={qrUrl} size={104} level="M" />
            ) : (
              <div className="flex h-[104px] w-[104px] items-center justify-center text-zinc-700">
                <Loader2 className="h-5 w-5 animate-spin" />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
