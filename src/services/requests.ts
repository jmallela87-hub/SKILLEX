import { supabase } from '@/lib/supabase';
import { unwrap } from '@/lib/errors';
import type { RequestRow } from '@/types';

export async function sendExchangeRequest(receiverId: string, offeredSkillId: string, requestedSkillId: string, message: string) {
  return unwrap(await supabase.rpc('send_skill_request', {
    p_receiver: receiverId, p_kind: 'exchange', p_offered_skill: offeredSkillId,
    p_requested_skill: requestedSkillId, p_message: message,
  })) as string;
}

export async function sendConnectRequest(receiverId: string, message: string) {
  return unwrap(await supabase.rpc('send_skill_request', {
    p_receiver: receiverId, p_kind: 'connect', p_offered_skill: null, p_requested_skill: null, p_message: message,
  })) as string;
}

/** Returns the conversation id when accepted. */
export async function respondToRequest(id: string, accept: boolean): Promise<string | null> {
  return unwrap(await supabase.rpc('respond_skill_request', { p_request: id, p_accept: accept })) as string | null;
}

export async function cancelRequest(id: string) {
  unwrap(await supabase.rpc('cancel_skill_request', { p_request: id }));
}

export async function getMyRequests(): Promise<RequestRow[]> {
  return (unwrap(await supabase.rpc('get_my_requests')) as RequestRow[]) ?? [];
}

/** Skills a person lists (for the exchange-request picker). RLS limits to viewable profiles. */
export async function getUserSkills(userId: string) {
  const rows = unwrap(await supabase.from('user_skills').select('skill:skills(id,name)').eq('user_id', userId)) as unknown as { skill: { id: string; name: string } }[];
  return rows.map((r) => r.skill).filter(Boolean);
}
