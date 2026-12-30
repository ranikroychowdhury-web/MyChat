import type { UserProfile } from '../types';

export const MENTION_TOKEN_REGEX = /(@[a-zA-Z0-9_.-]+)/g;

export function isUserMentionedInContent(
  content: string | null | undefined,
  currentUser?: Pick<UserProfile, 'username' | 'displayName'> | null
): boolean {
  if (typeof content !== 'string' || !content) return false;
  const lower = content.toLowerCase();
  if (/(?:^|\s)@everyone(?:\b|$)/i.test(lower)) {
    return true;
  }
  if (!currentUser) return false;

  const username = currentUser.username?.trim().toLowerCase();
  if (username) {
    const escaped = username.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp(`(?:^|\\s)@${escaped}(?:\\b|$)`, 'i').test(lower)) {
      return true;
    }
  }

  const displayName = currentUser.displayName?.trim().toLowerCase();
  if (displayName && !/\s/.test(displayName)) {
    const escapedDisplay = displayName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp(`(?:^|\\s)@${escapedDisplay}(?:\\b|$)`, 'i').test(lower)) {
      return true;
    }
  }

  return false;
}
