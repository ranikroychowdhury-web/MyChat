const PUBLIC_APP_ORIGIN = 'https://mychat-rosy-pi.vercel.app';

export function buildFriendInviteUrl(identifier: string): string {
  const cleanId = identifier.trim().replace(/^@/, '');
  let baseOrigin = PUBLIC_APP_ORIGIN;
  if (typeof window !== 'undefined') {
    const origin = window.location.origin;
    if (
      origin &&
      !origin.startsWith('capacitor://') &&
      !origin.includes('localhost') &&
      !origin.includes('127.0.0.1')
    ) {
      baseOrigin = origin;
    }
  }
  return `${baseOrigin}/?addFriend=${encodeURIComponent(cleanId)}`;
}

export function extractAddFriendTarget(rawInput: string): string | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  try {
    if (trimmed.includes('://') || trimmed.startsWith('/')) {
      const parsed = new URL(trimmed, PUBLIC_APP_ORIGIN);
      const param = parsed.searchParams.get('addFriend');
      if (param && param.trim()) {
        return param.trim().replace(/^@/, '');
      }
    }
  } catch {
    // Not a URL; fall through to raw query / handle parsing
  }

  const queryMatch = trimmed.match(/[?&]addFriend=([^&#]+)/i);
  if (queryMatch?.[1]) {
    try {
      return decodeURIComponent(queryMatch[1]).trim().replace(/^@/, '');
    } catch {
      return queryMatch[1].trim().replace(/^@/, '');
    }
  }

  const cleanHandle = trimmed.replace(/^@/, '');
  if (/^[a-zA-Z0-9_.-]{2,48}$/.test(cleanHandle)) {
    return cleanHandle;
  }

  return null;
}
