import { supabase } from '@/lib/supabase';
import { unwrap } from '@/lib/errors';
import type { ActivityRow, BlockedUser, NotificationRow, ReportReason, SavedItem, SavedType } from '@/types';

// ---- notifications ----
export async function getNotifications(userId: string, limit = 30): Promise<NotificationRow[]> {
  return unwrap(await supabase.from('notifications').select('*').eq('user_id', userId)
    .order('created_at', { ascending: false }).limit(limit)) as NotificationRow[];
}
export async function markAllNotificationsRead(userId: string) {
  unwrap(await supabase.from('notifications').update({ read_at: new Date().toISOString() })
    .eq('user_id', userId).is('read_at', null));
}
export function subscribeToNotifications(userId: string, cb: (n: NotificationRow) => void) {
  return supabase.channel(`notifications:${userId}:${Math.random().toString(36).slice(2)}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` },
      (p) => cb(p.new as NotificationRow))
    .subscribe();
}

// ---- activity ----
export async function getActivity(userId: string, limit = 20): Promise<ActivityRow[]> {
  return unwrap(await supabase.from('user_activity').select('id,type,entity_type,entity_id,summary,created_at')
    .eq('user_id', userId).order('created_at', { ascending: false }).limit(limit)) as ActivityRow[];
}

// ---- saved ----
export async function getSavedItems(): Promise<SavedItem[]> {
  return (unwrap(await supabase.rpc('get_my_saved_items')) as SavedItem[]) ?? [];
}
export async function getSavedIds(userId: string, type: SavedType): Promise<Set<string>> {
  const rows = unwrap(await supabase.from('saved_items').select('item_id').eq('user_id', userId).eq('item_type', type)) as { item_id: string }[];
  return new Set(rows.map((r) => r.item_id));
}
export async function saveItem(userId: string, type: SavedType, id: string) {
  const { error } = await supabase.from('saved_items').insert({ user_id: userId, item_type: type, item_id: id });
  if (error && error.code !== '23505') unwrap({ data: null, error });
}
export async function unsaveItem(userId: string, type: SavedType, id: string) {
  unwrap(await supabase.from('saved_items').delete().eq('user_id', userId).eq('item_type', type).eq('item_id', id));
}
export async function removeSaved(id: string) { unwrap(await supabase.from('saved_items').delete().eq('id', id)); }

// ---- safety ----
export async function blockUser(targetId: string) { unwrap(await supabase.rpc('block_user', { p_target: targetId })); }
export async function unblockUser(blockerId: string, targetId: string) {
  unwrap(await supabase.from('blocked_users').delete().eq('blocker_id', blockerId).eq('blocked_id', targetId));
}
export async function getBlockedUsers(): Promise<BlockedUser[]> {
  return (unwrap(await supabase.rpc('get_blocked_users')) as BlockedUser[]) ?? [];
}
export async function reportUser(reporterId: string, reportedId: string, reason: ReportReason, details: string) {
  unwrap(await supabase.from('user_reports').insert({ reporter_id: reporterId, reported_id: reportedId, reason, details: details.trim() }));
}
