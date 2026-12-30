import { useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Check, Copy, Crown, Info, RefreshCw, Sparkles } from 'lucide-react';

const APP_VERSION = 'v0.1.0';
const PUBLIC_APP_URL = 'https://mychat-rosy-pi.vercel.app';

export function AboutSettingsTab() {
  const isNativeApk = Capacitor.isNativePlatform();
  const [updateStatus, setUpdateStatus] = useState<string | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);

  const inviteUrl =
    typeof window !== 'undefined' && window.location.origin.startsWith('http')
      ? window.location.origin
      : PUBLIC_APP_URL;

  const handleCheckForUpdates = async () => {
    setCheckingUpdate(true);
    setUpdateStatus(null);
    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg) {
          await reg.update();
          if (reg.waiting) {
            reg.waiting.postMessage({ type: 'SKIP_WAITING' });
          }
        }
      }
      setUpdateStatus('Latest version checked — reloading MyChat...');
      window.setTimeout(() => {
        window.location.reload();
      }, 600);
    } catch {
      window.location.reload();
    } finally {
      setCheckingUpdate(false);
    }
  };

  const handleCopyInviteLink = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(inviteUrl);
      } else {
        const ta = document.createElement('textarea');
        ta.value = inviteUrl;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopiedInvite(true);
      window.setTimeout(() => setCopiedInvite(false), 2200);
    } catch {
      setUpdateStatus(`App Invite Link: ${inviteUrl}`);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-[#9D4EDD]/35 bg-gradient-to-br from-[#1E1B2E] via-[#171425] to-[#121218] p-5 shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-[#9D4EDD]/50 bg-[#9D4EDD]/20 text-[#e0aaff] shadow-[0_0_18px_rgba(157,78,221,0.3)]">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h4 className="text-base font-extrabold text-white">MyChat</h4>
              <p className="text-xs text-zinc-400">
                Obsidian &amp; Violet Gaming Community Hub
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="rounded-full border border-[#9D4EDD]/45 bg-[#121218] px-3 py-1 font-mono text-xs font-bold text-[#e0aaff]">
              {APP_VERSION}
            </span>
            <span className="rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-300">
              {isNativeApk ? 'Android APK' : 'Web / PWA'}
            </span>
          </div>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-zinc-300">
          Real-time channels, low-latency voice lobbies, Push-to-Talk &amp; noise gating, synchronized YouTube watch-parties, interactive server bots, and scrim brackets built for squads across desktop and Android.
        </p>
      </div>

      {/* Creator Credit */}
      <div className="rounded-2xl border border-[#9D4EDD]/30 bg-[#1E1B2E] p-4 shadow-lg">
        <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#c77dff]">
          <Info className="h-3.5 w-3.5" />
          Creator &amp; Founder
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#9D4EDD]/35 bg-[#121218] px-3.5 py-3">
          <span className="text-sm font-extrabold tracking-wide text-white">
            RANIK ROY CHOWDHURY
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-[#9D4EDD] px-2.5 py-0.5 text-[11px] font-bold text-white shadow-[0_0_12px_rgba(157,78,221,0.45)]">
            <Crown className="h-3 w-3" />
            Founder &amp; Creator
          </span>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="rounded-2xl border border-violet-500/20 bg-[#1E1B2E] p-4 space-y-3">
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            disabled={checkingUpdate}
            onClick={() => void handleCheckForUpdates()}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#9D4EDD] px-4 py-2.5 text-xs font-bold text-white shadow-[0_0_14px_rgba(157,78,221,0.45)] transition hover:brightness-110 disabled:opacity-60"
          >
            <RefreshCw className={checkingUpdate ? 'h-3.5 w-3.5 animate-spin' : 'h-3.5 w-3.5'} />
            Check for Updates / Reload
          </button>

          <button
            type="button"
            onClick={() => void handleCopyInviteLink()}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-[#9D4EDD]/40 bg-[#121218] px-4 py-2.5 text-xs font-bold text-purple-200 transition hover:border-[#9D4EDD] hover:text-white"
          >
            {copiedInvite ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" />
                <span className="text-emerald-300">Link Copied!</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5 text-[#c77dff]" />
                <span>Copy App Invite Link</span>
              </>
            )}
          </button>
        </div>

        {updateStatus && (
          <p className="text-xs font-medium text-[#e0aaff]">{updateStatus}</p>
        )}
      </div>
    </div>
  );
}
