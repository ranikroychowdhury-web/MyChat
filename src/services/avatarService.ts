import { supabase } from '../lib/supabase';

const MAX_AVATAR_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);
const ALLOWED_EXT_MAP: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

function resolveImageExtension(file: File): string {
  if (ALLOWED_MIME_TYPES.has(file.type)) {
    return ALLOWED_EXT_MAP[file.type];
  }
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'jpg';
  if (lower.endsWith('.png')) return 'png';
  if (lower.endsWith('.webp')) return 'webp';
  if (lower.endsWith('.gif')) return 'gif';
  throw new Error('Please choose a JPG, PNG, WebP, or GIF image.');
}

async function uploadToAvatarsBucket(objectPath: string, file: File): Promise<string> {
  if (!supabase) throw new Error('Supabase is not configured.');
  if (file.size > MAX_AVATAR_BYTES) {
    throw new Error('Image must be 5 MB or smaller.');
  }

  const ext = resolveImageExtension(file);
  const fullPath = `${objectPath}.${ext}`;

  const { error } = await supabase.storage.from('avatars').upload(fullPath, file, {
    cacheControl: '3600',
    upsert: true,
    contentType: file.type || `image/${ext === 'jpg' ? 'jpeg' : ext}`,
  });

  if (error) throw new Error(error.message);

  const { data } = supabase.storage.from('avatars').getPublicUrl(fullPath);
  return data.publicUrl;
}

/** Uploads a user's profile picture under `<userId>/avatar-<timestamp>.<ext>` in `avatars`. */
export async function uploadProfileAvatarImage(userId: string, file: File): Promise<string> {
  return uploadToAvatarsBucket(`${userId}/avatar-${Date.now()}`, file);
}

/** Uploads a user's profile banner under `banners/<userId>/banner-<timestamp>.<ext>` in `avatars`. */
export async function uploadProfileBannerImage(userId: string, file: File): Promise<string> {
  return uploadToAvatarsBucket(`banners/${userId}/banner-${Date.now()}`, file);
}

/** Uploads a server icon under `servers/<serverId>/icon-<timestamp>.<ext>` in `avatars`. */
export async function uploadServerIconImage(serverId: string, file: File): Promise<string> {
  return uploadToAvatarsBucket(`servers/${serverId}/icon-${Date.now()}`, file);
}
