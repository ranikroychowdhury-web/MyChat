import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  AlertCircle,
  ArrowRight,
  AtSign,
  CheckCircle2,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  User,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../lib/supabase';
import {
  createQrLoginSession,
  fetchQrSessionStatus,
  type QrSessionRecord,
} from '../../services/qrLoginService';
import { cn } from '../../lib/cn';

type AuthMode = 'login' | 'register' | 'forgot';

interface AuthScreenProps {
  onOpenUiPreview?: () => void;
}

export function AuthScreen({ onOpenUiPreview }: AuthScreenProps) {
  const {
    isConfigured,
    isRecoveryMode,
    authError,
    signIn,
    signUp,
    sendPasswordReset,
    completePasswordRecovery,
  } = useAuth();

  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Discord-style QR Login state
  const [mobileShowQr, setMobileShowQr] = useState(false);
  const [qrToken, setQrToken] = useState<string | null>(null);
  const [qrExpiresAtMs, setQrExpiresAtMs] = useState<number>(0);
  const [qrSecondsLeft, setQrSecondsLeft] = useState<number>(120);
  const [qrLoading, setQrLoading] = useState(false);
  const [qrStatusText, setQrStatusText] = useState<string | null>(null);
  const [qrError, setQrError] = useState<string | null>(null);

  const hasIncomingQrApproval =
    typeof window !== 'undefined' &&
    Boolean(new URLSearchParams(window.location.search).get('qr_token'));

  const generateNewQrSession = useCallback(async () => {
    if (!isConfigured || !supabase) return;
    setQrLoading(true);
    setQrError(null);
    setQrStatusText(null);
    try {
      const { sessionToken, expiresAt } = await createQrLoginSession();
      setQrToken(sessionToken);
      const expMs = new Date(expiresAt).getTime();
      setQrExpiresAtMs(expMs);
      setQrSecondsLeft(Math.max(0, Math.ceil((expMs - Date.now()) / 1000)));
    } catch (err) {
      setQrError(err instanceof Error ? err.message : 'Unable to generate QR session.');
    } finally {
      setQrLoading(false);
    }
  }, [isConfigured]);

  useEffect(() => {
    if (isRecoveryMode || mode !== 'login' || !isConfigured) return;
    void generateNewQrSession();
  }, [isRecoveryMode, mode, isConfigured, generateNewQrSession]);

  // 2-minute countdown timer
  useEffect(() => {
    if (!qrToken || !qrExpiresAtMs || mode !== 'login') return;
    const interval = window.setInterval(() => {
      const left = Math.max(0, Math.ceil((qrExpiresAtMs - Date.now()) / 1000));
      setQrSecondsLeft(left);
    }, 1000);
    return () => window.clearInterval(interval);
  }, [qrToken, qrExpiresAtMs, mode]);

  // Listen via Supabase Realtime (+ short fallback check) for QR approval
  useEffect(() => {
    if (!qrToken || !isConfigured || !supabase || mode !== 'login' || isRecoveryMode) {
      return;
    }

    const sb = supabase;
    let active = true;

    const completeQrLogin = async (record: QrSessionRecord) => {
      if (!active) return;
      if (record.status === 'approved' && record.access_token && record.refresh_token) {
        active = false;
        setQrStatusText('Approved! Signing you in...');
        const { error: sessionErr } = await sb.auth.setSession({
          access_token: record.access_token,
          refresh_token: record.refresh_token,
        });
        if (sessionErr) {
          setQrError(sessionErr.message);
          setQrStatusText(null);
        }
      }
    };

    const qrChannel = sb
      .channel(`qr-login:${qrToken}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'qr_login_sessions',
          filter: `session_token=eq.${qrToken}`,
        },
        (payload) => {
          const row = payload.new as QrSessionRecord | null;
          if (row) void completeQrLogin(row);
        }
      )
      .subscribe();

    const pollInterval = window.setInterval(() => {
      if (Date.now() > qrExpiresAtMs) return;
      void fetchQrSessionStatus(qrToken).then((row) => {
        if (row) void completeQrLogin(row);
      });
    }, 3000);

    return () => {
      active = false;
      window.clearInterval(pollInterval);
      void sb.removeChannel(qrChannel);
    };
  }, [qrToken, qrExpiresAtMs, isConfigured, mode, isRecoveryMode]);

  const resetMessages = () => {
    setError(null);
    setNotice(null);
  };

  const handleRecoverySubmit = async (e: FormEvent) => {
    e.preventDefault();
    resetMessages();
    if (password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      await completePasswordRecovery(password);
      setNotice('Password updated! You are now signed in.');
      setPassword('');
      setConfirmPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update password.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    resetMessages();

    if (!isConfigured) {
      setError(
        'Supabase keys are missing. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env.local first.'
      );
      return;
    }

    if (!email.trim()) {
      setError('Please enter your email address.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'forgot') {
        await sendPasswordReset(email.trim());
        setNotice(
          `Password reset email sent to ${email.trim()}. Check your inbox and open the link to set a new password.`
        );
        return;
      }

      if (password.length < 6) {
        setError('Password must be at least 6 characters.');
        return;
      }

      if (mode === 'register') {
        const cleanUsername = username.trim().toLowerCase();
        if (!/^[a-z0-9_.]{3,24}$/.test(cleanUsername)) {
          setError(
            'Username must be 3–24 characters using only lowercase letters, numbers, underscores, or dots.'
          );
          return;
        }
        if (!displayName.trim()) {
          setError('Please enter a display name.');
          return;
        }

        const result = await signUp({
          email: email.trim(),
          password,
          username: cleanUsername,
          displayName: displayName.trim(),
        });

        if (result.needsEmailConfirmation) {
          setNotice(
            `Account created! Please confirm your email (${email.trim()}) from your inbox, then sign in.`
          );
          setMode('login');
          setPassword('');
        }
        return;
      }

      await signIn(email.trim(), password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const activeError = error || authError;

  return (
    <div className="relative h-full w-full overflow-y-auto overflow-x-hidden overscroll-none bg-gradient-to-br from-[#121218] via-[#1c132d] to-[#121218]">
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -left-24 -top-24 h-96 w-96 rounded-full bg-[#9D4EDD]/20 blur-[120px]" />
        <div className="absolute -bottom-24 -right-24 h-96 w-96 rounded-full bg-fuchsia-600/20 blur-[120px]" />
      </div>

      <div className="relative z-10 flex min-h-full w-full flex-col items-center justify-center px-4 py-6">
        <div
          className={cn(
            'w-full rounded-2xl border border-violet-500/20 bg-[#14111f]/95 p-5 shadow-2xl shadow-violet-950/50 backdrop-blur-xl transition-all sm:p-7',
            mode === 'login' && !isRecoveryMode ? 'max-w-3xl' : 'max-w-md'
          )}
        >
        <div className="mb-6 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-600 shadow-lg shadow-violet-600/30">
              <Sparkles className="h-5 w-5 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-white">MyChat</h1>
              <p className="text-xs text-violet-300/80">Communities, voice & real-time chat</p>
            </div>
          </div>
          <span
            className={cn(
              'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium',
              isConfigured
                ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-200'
                : 'border-amber-400/30 bg-amber-500/10 text-amber-200'
            )}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            {isConfigured ? 'Supabase Ready' : 'Setup Needed'}
          </span>
        </div>

        {!isConfigured && (
          <div className="mb-5 rounded-xl border border-amber-500/25 bg-amber-500/10 p-3.5 text-xs leading-relaxed text-amber-200/95">
            <p className="font-semibold text-amber-100">Connect your Supabase project:</p>
            <ol className="mt-1.5 list-decimal space-y-1 pl-4">
              <li>
                Run <code className="text-amber-100">supabase/migrations/001_stage2_auth_profiles.sql</code> in Supabase SQL Editor.
              </li>
              <li>
                Create <code className="text-amber-100">.env.local</code> with <code className="text-amber-100">VITE_SUPABASE_URL</code> and <code className="text-amber-100">VITE_SUPABASE_ANON_KEY</code>.
              </li>
              <li>Restart the dev server to activate real login & registration.</li>
            </ol>
          </div>
        )}

        {isRecoveryMode ? (
          <form onSubmit={handleRecoverySubmit} className="space-y-4">
            <div className="rounded-xl border border-violet-500/25 bg-violet-500/10 p-3 text-xs text-violet-200">
              <strong className="flex items-center gap-1.5 text-white">
                <KeyRound className="h-4 w-4 text-violet-400" />
                Set Your New Password
              </strong>
              <p className="mt-1 text-zinc-300">
                Enter a new password for your MyChat account below.
              </p>
            </div>

            {activeError && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                <span>{activeError}</span>
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">New Password</label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  className="w-full rounded-xl border border-violet-500/20 bg-[#0d0b14] py-2.5 pl-9 pr-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-violet-400 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Confirm New Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="w-full rounded-xl border border-violet-500/20 bg-[#0d0b14] py-2.5 pl-9 pr-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-violet-400 focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 py-2.5 text-sm font-semibold text-white shadow-lg shadow-violet-600/30 transition hover:brightness-110 disabled:opacity-60"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Save New Password'}
            </button>
          </form>
        ) : (
          <div
            className={cn(
              mode === 'login'
                ? 'grid grid-cols-1 gap-6 md:grid-cols-[1fr_auto_245px]'
                : 'block'
            )}
          >
            <div>
              {hasIncomingQrApproval && (
                <div className="mb-4 flex items-start gap-2 rounded-xl border border-violet-400/35 bg-violet-500/15 px-3.5 py-2.5 text-xs text-violet-100">
                  <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-violet-300" />
                  <span>
                    Sign in below to approve the QR login request from your other device.
                  </span>
                </div>
              )}

              {mode === 'login' && (
                <div className="mb-4 flex items-center justify-between rounded-xl border border-violet-500/20 bg-[#0d0b14] p-1 md:hidden">
                  <button
                    type="button"
                    onClick={() => setMobileShowQr(false)}
                    className={cn(
                      'flex-1 rounded-lg py-1.5 text-xs font-semibold transition',
                      !mobileShowQr
                        ? 'bg-violet-600 text-white'
                        : 'text-zinc-400 hover:text-zinc-200'
                    )}
                  >
                    Email &amp; Password
                  </button>
                  <button
                    type="button"
                    onClick={() => setMobileShowQr(true)}
                    className={cn(
                      'flex-1 rounded-lg py-1.5 text-xs font-semibold transition',
                      mobileShowQr
                        ? 'bg-violet-600 text-white'
                        : 'text-zinc-400 hover:text-zinc-200'
                    )}
                  >
                    QR Code Login
                  </button>
                </div>
              )}

              <div className={cn(mode === 'login' && mobileShowQr ? 'hidden md:block' : 'block')}>
                {/* Mode Switcher */}
                <div className="mb-5 grid grid-cols-3 gap-1 rounded-xl border border-violet-500/15 bg-[#0d0b14] p-1">
                  {(
                    [
                      ['login', 'Sign In'],
                      ['register', 'Register'],
                      ['forgot', 'Reset'],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        setMode(key);
                        setMobileShowQr(false);
                        resetMessages();
                      }}
                      className={cn(
                        'rounded-lg py-2 text-xs font-semibold transition',
                        mode === key
                          ? 'bg-gradient-to-r from-violet-600 to-purple-600 text-white shadow-md shadow-violet-900/40'
                          : 'text-zinc-400 hover:text-zinc-200'
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {activeError && (
                  <div className="mb-4 flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                    <span>{activeError}</span>
                  </div>
                )}

                {notice && (
                  <div className="mb-4 flex items-start gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                    <span>{notice}</span>
                  </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'register' && (
                <>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                      Display Name
                    </label>
                    <div className="relative">
                      <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                      <input
                        type="text"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="How friends see you (e.g. Ranik)"
                        className="w-full rounded-xl border border-violet-500/20 bg-[#0d0b14] py-2.5 pl-9 pr-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-violet-400 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                      Username
                    </label>
                    <div className="relative">
                      <AtSign className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                      <input
                        type="text"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="unique_handle"
                        className="w-full rounded-xl border border-violet-500/20 bg-[#0d0b14] py-2.5 pl-9 pr-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-violet-400 focus:outline-none"
                      />
                    </div>
                  </div>
                </>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-xl border border-violet-500/20 bg-[#0d0b14] py-2.5 pl-9 pr-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-violet-400 focus:outline-none"
                  />
                </div>
              </div>

              {mode !== 'forgot' && (
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="At least 6 characters"
                      className="w-full rounded-xl border border-violet-500/20 bg-[#0d0b14] py-2.5 pl-9 pr-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-violet-400 focus:outline-none"
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 py-2.5 text-sm font-semibold text-white shadow-lg shadow-violet-600/30 transition hover:brightness-110 active:scale-[0.99] disabled:opacity-60"
              >
                  {submitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <>
                      {mode === 'login' && 'Sign In to MyChat'}
                      {mode === 'register' && 'Create Account'}
                      {mode === 'forgot' && 'Send Password Reset Email'}
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
              </form>
              </div>
            </div>

            {mode === 'login' && (
              <>
                <div className="hidden w-px bg-violet-500/15 md:block" />
                <div
                  className={cn(
                    'flex-col items-center justify-center rounded-2xl border border-violet-500/20 bg-[#100d1b] p-5 text-center',
                    mobileShowQr ? 'flex' : 'hidden md:flex'
                  )}
                >
                  <div className="relative flex h-[176px] w-[176px] items-center justify-center rounded-2xl bg-white p-2.5 shadow-lg">
                    {qrLoading ? (
                      <Loader2 className="h-7 w-7 animate-spin text-violet-600" />
                    ) : (
                      <QRCodeSVG
                        value={
                          qrToken
                            ? `${window.location.origin}/?qr_token=${qrToken}`
                            : `${window.location.origin}/?qr_token=preview-demo`
                        }
                        size={156}
                        bgColor="#ffffff"
                        fgColor="#14111f"
                        level="M"
                      />
                    )}
                    {isConfigured && qrToken && qrSecondsLeft <= 0 && !qrLoading && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center rounded-2xl bg-[#14111f]/90 p-3 text-white backdrop-blur-xs">
                        <p className="text-xs font-bold">QR Expired</p>
                        <button
                          type="button"
                          onClick={() => void generateNewQrSession()}
                          className="mt-2 inline-flex items-center gap-1 rounded-lg bg-violet-600 px-3 py-1.5 text-[11px] font-semibold hover:bg-violet-500"
                        >
                          <RefreshCw className="h-3 w-3" />
                          Refresh
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="mt-3.5 flex items-center gap-1.5 text-sm font-bold text-white">
                    <QrCode className="h-4 w-4 text-violet-400" />
                    <span>Log in with QR Code</span>
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-zinc-400">
                    Scan with your phone camera or open{' '}
                    <span className="text-violet-300">Settings → Scan / Approve QR Login</span>{' '}
                    while signed in.
                  </p>

                  {isConfigured ? (
                    <div className="mt-3 flex items-center gap-2 text-[11px]">
                      <span className="rounded-md bg-violet-500/15 px-2 py-0.5 font-mono font-semibold text-violet-200">
                        {Math.floor(qrSecondsLeft / 60)}:
                        {String(qrSecondsLeft % 60).padStart(2, '0')}
                      </span>
                      <button
                        type="button"
                        onClick={() => void generateNewQrSession()}
                        className="inline-flex items-center gap-1 rounded-md border border-violet-500/25 px-2 py-0.5 text-zinc-300 transition hover:border-violet-400 hover:text-white"
                      >
                        <RefreshCw className="h-3 w-3" />
                        Refresh
                      </button>
                    </div>
                  ) : (
                    <p className="mt-2 text-[10px] text-amber-300/80">
                      Connect Supabase to enable live QR sync
                    </p>
                  )}

                  {qrStatusText && (
                    <p className="mt-2 text-xs font-semibold text-emerald-300">
                      {qrStatusText}
                    </p>
                  )}
                  {qrError && (
                    <p className="mt-2 text-[11px] text-rose-300">{qrError}</p>
                  )}
                </div>
              </>
            )}
          </div>
        )}

        {!isConfigured && onOpenUiPreview && (
          <div className="mt-5 border-t border-violet-500/15 pt-4 text-center">
            <button
              type="button"
              onClick={onOpenUiPreview}
              className="text-xs font-medium text-violet-300 underline-offset-4 hover:text-white hover:underline"
            >
              Continue in UI Preview Mode (without Supabase login)
            </button>
          </div>
        )}
        </div>
      </div>
    </div>
  );
}
