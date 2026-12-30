import type { User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { INITIAL_SETTINGS } from '../data/mockData';
import { normalizeGameStatusState } from '../data/gameStatus';
import type { GameStatusState, UserProfile, UserSettings, UserStatus } from '../types';

const LOCAL_STATUS_STATE_KEY_PREFIX = 'mychat_status_state_';
const LOCAL_GAME_UID_KEY_PREFIX = 'mychat_public_game_uid_';

function readLocalPublicGameUidFallback(userId: string): string {
  if (typeof window === 'undefined') return '';
  try {
    return window.localStorage.getItem(`${LOCAL_GAME_UID_KEY_PREFIX}${userId}`) ?? '';
  } catch {
    return '';
  }
}

function writeLocalPublicGameUidFallback(userId: string, uid: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${LOCAL_GAME_UID_KEY_PREFIX}${userId}`, uid);
  } catch {
    // Ignore storage access errors
  }
}

function readLocalStatusStateFallback(userId: string): GameStatusState | null {
  if (typeof window === 'undefined') return null;
  try {
    const val = window.localStorage.getItem(`${LOCAL_STATUS_STATE_KEY_PREFIX}${userId}`);
    if (val === 'online' || val === 'in_game' || val === 'lfg' || val === 'afk') {
      return val;
    }
  } catch {
    // Ignore storage access errors
  }
  return null;
}

function writeLocalStatusStateFallback(userId: string, state: GameStatusState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${LOCAL_STATUS_STATE_KEY_PREFIX}${userId}`, state);
  } catch {
    // Ignore storage access errors
  }
}

interface ProfileRow {
  id: string;
  username: string;
  display_name: string;
  tag: string;
  avatar_color: string;
  avatar_initials: string;
  avatar_url: string | null;
  banner_color: string;
  banner_url: string | null;
  status: UserStatus;
  status_state?: string | null;
  custom_status: string | null;
  public_game_uid?: string | null;
  bio: string;
  is_admin?: boolean;
  created_at: string;
}

interface UserSettingsRow {
  user_id: string;
  theme_accent: UserSettings['themeAccent'];
  compact_mode: boolean;
  show_online_status: boolean;
  allow_dms_from_server_members: boolean;
  friend_requests_from_everyone: boolean;
  desktop_notifications: boolean;
  sound_effects: boolean;
  mention_badges: boolean;
  noise_suppression: boolean;
}

function deriveInitials(name: string): string {
  const cleaned = name.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  return cleaned.slice(0, 2) || 'MC';
}

function mapProfileRow(row: ProfileRow, email?: string): UserProfile {
  const displayName = row.display_name || row.username || 'MyChat User';
  const status = row.status || 'online';
  return {
    id: row.id,
    username: row.username || 'user',
    displayName,
    tag: row.tag || '#0001',
    email,
    avatarColor: row.avatar_color || 'from-violet-500 to-fuchsia-500',
    avatarInitials: row.avatar_initials || deriveInitials(displayName),
    avatarUrl: row.avatar_url ?? undefined,
    bannerColor: row.banner_color || '#5865F2',
    bannerUrl: row.banner_url ?? undefined,
    status,
    statusState: normalizeGameStatusState(
      row.status_state ?? readLocalStatusStateFallback(row.id),
      status
    ),
    customStatus: row.custom_status ?? '',
    publicGameUid: row.public_game_uid ?? readLocalPublicGameUidFallback(row.id),
    bio: row.bio ?? '',
    role: 'Owner',
    isAdmin: Boolean(row.is_admin),
    joinedAt: row.created_at
      ? new Date(row.created_at).toLocaleDateString(undefined, {
          month: 'short',
          year: 'numeric',
        })
      : '',
  };
}

function mapSettingsRow(row: UserSettingsRow): UserSettings {
  return {
    themeAccent: row.theme_accent,
    compactMode: row.compact_mode,
    showOnlineStatus: row.show_online_status,
    allowDMsFromServerMembers: row.allow_dms_from_server_members,
    friendRequestsFromEveryone: row.friend_requests_from_everyone,
    desktopNotifications: row.desktop_notifications,
    soundEffects: row.sound_effects,
    mentionBadges: row.mention_badges,
    noiseSuppression: row.noise_suppression,
  };
}

export async function fetchOrCreateProfileAndSettings(user: User): Promise<{
  profile: UserProfile;
  settings: UserSettings;
}> {
  if (!supabase) {
    throw new Error('Supabase is not configured.');
  }

  const { data: existingProfile, error: profileError } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle<ProfileRow>();

  if (profileError) {
    throw new Error(profileError.message);
  }

  let profileRow = existingProfile;

  if (!profileRow) {
    const metaDisplay =
      typeof user.user_metadata?.display_name === 'string' &&
      user.user_metadata.display_name.trim()
        ? user.user_metadata.display_name.trim()
        : (user.email?.split('@')[0] ?? 'MyChat User');

    const metaUsername =
      typeof user.user_metadata?.username === 'string' && user.user_metadata.username.trim()
        ? user.user_metadata.username.trim().toLowerCase().replace(/[^a-z0-9_.]/g, '_')
        : `${metaDisplay.toLowerCase().replace(/[^a-z0-9_.]/g, '_')}_${user.id.slice(0, 4)}`;

    const { data: insertedProfile, error: insertError } = await supabase
      .from('profiles')
      .upsert(
        {
          id: user.id,
          username: metaUsername.slice(0, 24),
          display_name: metaDisplay,
          avatar_initials: deriveInitials(metaDisplay),
          tag: `#${Math.floor(1000 + Math.random() * 9000)}`,
        },
        { onConflict: 'id' }
      )
      .select('*')
      .single<ProfileRow>();

    if (insertError) {
      throw new Error(insertError.message);
    }
    profileRow = insertedProfile;
  }

  const { data: existingSettings, error: settingsError } = await supabase
    .from('user_settings')
    .select('*')
    .eq('user_id', user.id)
    .maybeSingle<UserSettingsRow>();

  if (settingsError) {
    throw new Error(settingsError.message);
  }

  let settingsRow = existingSettings;

  if (!settingsRow) {
    const { data: insertedSettings, error: insertSettingsErr } = await supabase
      .from('user_settings')
      .upsert({ user_id: user.id }, { onConflict: 'user_id' })
      .select('*')
      .single<UserSettingsRow>();

    if (insertSettingsErr) {
      throw new Error(insertSettingsErr.message);
    }
    settingsRow = insertedSettings;
  }

  return {
    profile: mapProfileRow(profileRow, user.email),
    settings: settingsRow ? mapSettingsRow(settingsRow) : INITIAL_SETTINGS,
  };
}

export async function updateProfileInDb(
  userId: string,
  patch: Partial<UserProfile>
): Promise<void> {
  if (!supabase) return;

  const dbPatch: Record<string, unknown> = {};
  if (patch.displayName !== undefined) {
    dbPatch.display_name = patch.displayName;
    dbPatch.avatar_initials = deriveInitials(patch.displayName);
  }
  if (patch.username !== undefined) dbPatch.username = patch.username;
  if (patch.avatarColor !== undefined) dbPatch.avatar_color = patch.avatarColor;
  if (patch.avatarUrl !== undefined) dbPatch.avatar_url = patch.avatarUrl || null;
  if (patch.bannerColor !== undefined) dbPatch.banner_color = patch.bannerColor;
  if (patch.bannerUrl !== undefined) dbPatch.banner_url = patch.bannerUrl || null;
  if (patch.status !== undefined) dbPatch.status = patch.status;
  if (patch.statusState !== undefined) {
    dbPatch.status_state = patch.statusState;
    writeLocalStatusStateFallback(userId, patch.statusState);
  }
  if (patch.customStatus !== undefined) dbPatch.custom_status = patch.customStatus ?? '';
  if (patch.publicGameUid !== undefined) {
    dbPatch.public_game_uid = patch.publicGameUid ?? '';
    writeLocalPublicGameUidFallback(userId, patch.publicGameUid ?? '');
  }
  if (patch.bio !== undefined) dbPatch.bio = patch.bio;

  if (Object.keys(dbPatch).length === 0) return;

  const { error } = await supabase.from('profiles').update(dbPatch).eq('id', userId);
  if (error) {
    // Auto-fallback if optional profile columns haven't been migrated yet
    if (
      (dbPatch.status_state !== undefined || dbPatch.public_game_uid !== undefined) &&
      /(status_state|public_game_uid)/i.test(error.message)
    ) {
      const fallbackPatch = { ...dbPatch };
      if (/status_state/i.test(error.message)) delete fallbackPatch.status_state;
      if (/public_game_uid/i.test(error.message)) delete fallbackPatch.public_game_uid;
      if (Object.keys(fallbackPatch).length === 0) return;
      const { error: fallbackErr } = await supabase
        .from('profiles')
        .update(fallbackPatch)
        .eq('id', userId);
      if (fallbackErr) {
        throw new Error(fallbackErr.message);
      }
      return;
    }
    throw new Error(error.message);
  }
}

export async function updateSettingsInDb(
  userId: string,
  patch: Partial<UserSettings>
): Promise<void> {
  if (!supabase) return;

  const dbPatch: Record<string, unknown> = {};
  if (patch.themeAccent !== undefined) dbPatch.theme_accent = patch.themeAccent;
  if (patch.compactMode !== undefined) dbPatch.compact_mode = patch.compactMode;
  if (patch.showOnlineStatus !== undefined) dbPatch.show_online_status = patch.showOnlineStatus;
  if (patch.allowDMsFromServerMembers !== undefined) {
    dbPatch.allow_dms_from_server_members = patch.allowDMsFromServerMembers;
  }
  if (patch.friendRequestsFromEveryone !== undefined) {
    dbPatch.friend_requests_from_everyone = patch.friendRequestsFromEveryone;
  }
  if (patch.desktopNotifications !== undefined) {
    dbPatch.desktop_notifications = patch.desktopNotifications;
  }
  if (patch.soundEffects !== undefined) dbPatch.sound_effects = patch.soundEffects;
  if (patch.mentionBadges !== undefined) dbPatch.mention_badges = patch.mentionBadges;
  if (patch.noiseSuppression !== undefined) dbPatch.noise_suppression = patch.noiseSuppression;

  if (Object.keys(dbPatch).length === 0) return;

  const { error } = await supabase
    .from('user_settings')
    .update(dbPatch)
    .eq('user_id', userId);

  if (error) {
    throw new Error(error.message);
  }
}
