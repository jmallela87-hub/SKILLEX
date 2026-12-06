import { supabase } from '@/lib/supabase';
import { unwrap } from '@/lib/errors';

export interface PostInput { skillName: string; title: string; description: string }

async function create(table: 'skill_needs' | 'skill_offers', userId: string, p: PostInput) {
  const skillId = unwrap(await supabase.rpc('get_or_create_skill', { p_name: p.skillName })) as string;
  unwrap(await supabase.from(table).insert({
    user_id: userId, skill_id: skillId, title: p.title.trim(), description: p.description.trim(),
  }));
}

export const createSkillNeed = (uid: string, p: PostInput) => create('skill_needs', uid, p);
export const createSkillOffer = (uid: string, p: PostInput) => create('skill_offers', uid, p);

export async function closePost(kind: 'offer' | 'need', id: string) {
  unwrap(await supabase.from(kind === 'offer' ? 'skill_offers' : 'skill_needs').update({ status: 'closed' }).eq('id', id));
}

export interface MyPost { id: string; kind: 'offer' | 'need'; title: string; status: string; created_at: string; skill: { name: string } | null }

export async function listMyPosts(userId: string): Promise<MyPost[]> {
  const [o, n] = await Promise.all([
    supabase.from('skill_offers').select('id,title,status,created_at,skill:skills(name)').eq('user_id', userId).order('created_at', { ascending: false }),
    supabase.from('skill_needs').select('id,title,status,created_at,skill:skills(name)').eq('user_id', userId).order('created_at', { ascending: false }),
  ]);
  const offers = (unwrap(o) as unknown as Omit<MyPost, 'kind'>[]).map((r) => ({ ...r, kind: 'offer' as const }));
  const needs = (unwrap(n) as unknown as Omit<MyPost, 'kind'>[]).map((r) => ({ ...r, kind: 'need' as const }));
  return [...offers, ...needs].sort((a, b) => b.created_at.localeCompare(a.created_at));
}
