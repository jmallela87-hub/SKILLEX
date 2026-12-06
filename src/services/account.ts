import { supabase } from '@/lib/supabase';
import { unwrap } from '@/lib/errors';
import { removeAllAvatars } from './storage';

/** Deletes avatar files (owner-scoped Storage policy), then the auth user (cascades all data). */
export async function deleteMyAccount(userId: string) {
  await removeAllAvatars(userId).catch(() => undefined);
  unwrap(await supabase.rpc('delete_my_account'));
  await supabase.auth.signOut().catch(() => undefined);
}

/** Collects everything the user owns that RLS lets them read, as a JSON download. */
export async function exportMyData(userId: string) {
  const own = async (table: string, col = 'user_id') =>
    unwrap(await supabase.from(table).select('*').eq(col, userId));
  const [profile, skills, learning, languages, needs, offers, saved, activity, notifications, blocked, reports] = await Promise.all([
    own('profiles', 'id'), own('user_skills'), own('learning_interests'), own('user_languages'),
    own('skill_needs'), own('skill_offers'), own('saved_items'), own('user_activity'),
    own('notifications'), own('blocked_users', 'blocker_id'), own('user_reports', 'reporter_id'),
  ]);
  const requests = unwrap(await supabase.from('skill_requests').select('*').or(`sender_id.eq.${userId},receiver_id.eq.${userId}`));
  const messages = unwrap(await supabase.from('messages').select('*').eq('sender_id', userId));
  return { exported_at: new Date().toISOString(), profile, skills, learning, languages, skill_needs: needs,
    skill_offers: offers, skill_requests: requests, messages_sent: messages, saved_items: saved,
    activity, notifications, blocked_users: blocked, reports_filed: reports };
}
