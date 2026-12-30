import { supabase } from '../lib/supabase';

export interface QrSessionRecord {
  session_token: string;
  status: string | null;
  access_token: string | null;
  refresh_token: string | null;
  expires_at: string | null;
}

export function extractQrTokenFromInput(rawInput: string): string | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  try {
    const parsed = new URL(trimmed);
    const paramToken = parsed.searchParams.get('qr_token')?.trim();
    if (paramToken) return paramToken;
  } catch {
    // Not a full URL; treat as raw token or query snippet
  }

  const queryMatch = trimmed.match(/qr_token=([a-zA-Z0-9_-]+)/);
  if (queryMatch) return queryMatch[1];

  if (/^[a-zA-Z0-9_-]{8,128}$/.test(trimmed)) {
    return trimmed;
  }

  return null;
}

export async function createQrLoginSession(): Promise<{
  sessionToken: string;
  expiresAt: string;
}> {
  if (!supabase) throw new Error('Supabase is not configured.');

  const sessionToken =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;

  const expiresAt = new Date(Date.now() + 2 * 60 * 1000).toISOString();

  const { error } = await supabase.from('qr_login_sessions').insert({
    session_token: sessionToken,
    status: 'pending',
    expires_at: expiresAt,
  });

  if (error) throw new Error(error.message);
  return { sessionToken, expiresAt };
}

export async function fetchQrSessionStatus(
  sessionToken: string
): Promise<QrSessionRecord | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('qr_login_sessions')
    .select('session_token, status, access_token, refresh_token, expires_at')
    .eq('session_token', sessionToken)
    .maybeSingle<QrSessionRecord>();

  if (error) return null;
  return data;
}

export async function approveQrLoginSession(rawToken: string): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured.');

  const token = extractQrTokenFromInput(rawToken);
  if (!token) {
    throw new Error('Invalid QR code or token format.');
  }

  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session?.access_token || !session?.refresh_token) {
    throw new Error('You must be signed in to approve a QR login.');
  }

  const existing = await fetchQrSessionStatus(token);
  if (!existing) {
    throw new Error('QR login session was not found or already expired.');
  }
  if (existing.expires_at && new Date(existing.expires_at).getTime() < Date.now()) {
    throw new Error('This QR code has expired. Refresh it on the other device.');
  }
  if (existing.status === 'approved') {
    return;
  }

  const { error } = await supabase
    .from('qr_login_sessions')
    .update({
      status: 'approved',
      approved_by: session.user.id,
      access_token: session.access_token,
      refresh_token: session.refresh_token,
    })
    .eq('session_token', token);

  if (error) throw new Error(error.message);
}
