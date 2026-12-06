import { supabase } from '@/lib/supabase';
import { unwrap } from '@/lib/errors';

export async function createCommunity(name: string, description: string, category: string) {
  return unwrap(await supabase.rpc('create_community', { p_name: name, p_description: description, p_category: category })) as string;
}
export async function joinCommunity(communityId: string, userId: string) {
  unwrap(await supabase.from('community_members').insert({ community_id: communityId, user_id: userId }));
}
export async function leaveCommunity(communityId: string, userId: string) {
  unwrap(await supabase.from('community_members').delete().eq('community_id', communityId).eq('user_id', userId));
}
