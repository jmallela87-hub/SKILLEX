import { supabase } from '@/lib/supabase';
import { unwrap } from '@/lib/errors';
import type { Language, Skill } from '@/types';

let skillsCache: Skill[] | null = null;
let langsCache: Language[] | null = null;

export async function listSkills(force = false): Promise<Skill[]> {
  if (skillsCache && !force) return skillsCache;
  skillsCache = unwrap(await supabase.from('skills').select('id,name,slug,category').order('name').limit(1000)) as Skill[];
  return skillsCache;
}

export async function listLanguages(): Promise<Language[]> {
  if (langsCache) return langsCache;
  langsCache = unwrap(await supabase.from('languages').select('id,code,name').order('name')) as Language[];
  return langsCache;
}

export function invalidateSkills() { skillsCache = null; }
