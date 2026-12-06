import { supabase } from '@/lib/supabase';
import { AppError, toMessage, unwrap } from '@/lib/errors';
import type { FullProfile, Language, Profile, ProfileCard, ProfileUpdate, PublicProfile, Skill } from '@/types';

export async function getMyProfile(userId: string): Promise<FullProfile | null> {
  const { data: profile, error } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle();
  if (error) throw new AppError(toMessage(error));
  if (!profile) return null;
  const [skills, learning, langs] = await Promise.all([
    supabase.from('user_skills').select('skill:skills(id,name,slug,category)').eq('user_id', userId).order('created_at'),
    supabase.from('learning_interests').select('skill:skills(id,name,slug,category)').eq('user_id', userId).order('created_at'),
    supabase.from('user_languages').select('language:languages(id,code,name)').eq('user_id', userId),
  ]);
  for (const r of [skills, learning, langs]) if (r.error) throw new AppError(toMessage(r.error));
  return {
    ...(profile as Profile),
    skills: (skills.data ?? []).map((r) => (r as unknown as { skill: Skill }).skill).filter(Boolean),
    learning: (learning.data ?? []).map((r) => (r as unknown as { skill: Skill }).skill).filter(Boolean),
    languages: (langs.data ?? []).map((r) => (r as unknown as { language: Language }).language).filter(Boolean),
  };
}

export async function updateMyProfile(userId: string, patch: ProfileUpdate): Promise<void> {
  if (patch.username) patch.username = patch.username.trim().toLowerCase();
  const { error } = await supabase.from('profiles').update(patch).eq('id', userId);
  if (error) {
    if (error.code === '23505') throw new AppError('That username is already taken.');
    throw new AppError(toMessage(error));
  }
}

export async function setMySkills(names: string[]) {
  unwrap(await supabase.rpc('set_my_skills', { p_names: names }));
}
export async function setMyLearningInterests(names: string[]) {
  unwrap(await supabase.rpc('set_my_learning_interests', { p_names: names }));
}
export async function setMyLanguages(ids: string[]) {
  unwrap(await supabase.rpc('set_my_languages', { p_language_ids: ids }));
}

export async function getPublicProfile(username: string): Promise<PublicProfile | null> {
  const data = unwrap(await supabase.rpc('get_public_profile', { p_username: username }));
  return ((data as PublicProfile[]) ?? [])[0] ?? null;
}

export async function getProfileCards(ids: string[]): Promise<Record<string, ProfileCard>> {
  const uniq = [...new Set(ids.filter(Boolean))];
  if (!uniq.length) return {};
  const data = unwrap(await supabase.rpc('get_profile_cards', { p_ids: uniq })) as ProfileCard[];
  return Object.fromEntries((data ?? []).map((c) => [c.id, c]));
}

/** Weighted completeness across the 5 onboarding areas. */
export function profileCompleteness(p: FullProfile | null) {
  const items = [
    { key: 'basic', label: 'Basic information', done: !!(p?.full_name && p?.username && p?.bio && p?.country) },
    { key: 'education', label: 'Education or profession', done: !!(p?.profession || p?.education) },
    { key: 'skills', label: 'Skills (know)', done: (p?.skills.length ?? 0) > 0 },
    { key: 'learning', label: 'Skills (want to learn)', done: (p?.learning.length ?? 0) > 0 },
    { key: 'languages', label: 'Languages', done: (p?.languages.length ?? 0) > 0 },
  ];
  const percent = Math.round((items.filter((i) => i.done).length / items.length) * 100);
  return { items, percent };
}
