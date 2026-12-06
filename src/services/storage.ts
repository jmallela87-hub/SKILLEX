import { supabase } from '@/lib/supabase';
import { AppError, toMessage } from '@/lib/errors';

const BUCKET = 'avatars';
const MAX_BYTES = 2 * 1024 * 1024;
const TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];

export function avatarUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}

/** Uploads to "<uid>/avatar-<ts>.<ext>" (folder enforced by Storage RLS) and removes older files. */
export async function uploadAvatar(userId: string, file: File): Promise<string> {
  if (!TYPES.includes(file.type)) throw new AppError('Use a PNG, JPG, WEBP or GIF image.');
  if (file.size > MAX_BYTES) throw new AppError('Image must be 2 MB or smaller.');
  const ext = file.type.split('/')[1].replace('jpeg', 'jpg');
  const path = `${userId}/avatar-${Date.now()}.${ext}`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type, upsert: false });
  if (error) throw new AppError(toMessage(error));
  await removeOtherAvatars(userId, path);
  return path;
}

async function removeOtherAvatars(userId: string, keep?: string) {
  const { data } = await supabase.storage.from(BUCKET).list(userId, { limit: 100 });
  const stale = (data ?? []).map((f) => `${userId}/${f.name}`).filter((p) => p !== keep);
  if (stale.length) await supabase.storage.from(BUCKET).remove(stale);
}

export async function removeAllAvatars(userId: string) { await removeOtherAvatars(userId); }
