import { supabase } from '@/lib/supabase';
import { unwrap } from '@/lib/errors';
import type { CommunityRow, PersonResult, ProjectRow, SkillPost } from '@/types';

export const PAGE_SIZE = 10;

export interface PeopleFilters {
  query?: string; skillIds?: string[]; mode?: 'any' | 'teach' | 'learn';
  levels?: string[]; location?: string; languageId?: string | null; sort?: 'recent' | 'name';
}

export async function searchPeople(f: PeopleFilters, page: number) {
  const rows = unwrap(await supabase.rpc('search_people', {
    p_query: f.query || null, p_skill_ids: f.skillIds?.length ? f.skillIds : null, p_mode: f.mode ?? 'any',
    p_levels: f.levels?.length ? f.levels : null, p_location: f.location || null,
    p_language_id: f.languageId || null, p_sort: f.sort ?? 'recent',
    p_limit: PAGE_SIZE, p_offset: page * PAGE_SIZE,
  })) as PersonResult[];
  return { rows: rows ?? [], total: Number(rows?.[0]?.total_count ?? 0) };
}

export async function listVisibleLocations(): Promise<string[]> {
  const rows = unwrap(await supabase.rpc('list_visible_locations')) as { location: string }[];
  return (rows ?? []).map((r) => r.location);
}

export async function listSkillPosts(kind: 'offer' | 'need', query: string, skillIds: string[], page: number) {
  const rows = unwrap(await supabase.rpc('list_skill_posts', {
    p_kind: kind, p_query: query || null, p_skill_ids: skillIds.length ? skillIds : null,
    p_limit: PAGE_SIZE, p_offset: page * PAGE_SIZE,
  })) as SkillPost[];
  return { rows: rows ?? [], total: Number(rows?.[0]?.total_count ?? 0) };
}

export async function listProjects(query: string, skillIds: string[], page: number, mine = false) {
  const rows = unwrap(await supabase.rpc('list_projects', {
    p_query: query || null, p_skill_ids: skillIds.length ? skillIds : null, p_mine: mine,
    p_limit: PAGE_SIZE, p_offset: page * PAGE_SIZE,
  })) as ProjectRow[];
  return { rows: rows ?? [], total: Number(rows?.[0]?.total_count ?? 0) };
}

export async function listCommunities(query: string, category: string, page: number) {
  const rows = unwrap(await supabase.rpc('list_communities', {
    p_query: query || null, p_category: category || null, p_limit: PAGE_SIZE, p_offset: page * PAGE_SIZE,
  })) as CommunityRow[];
  return { rows: rows ?? [], total: Number(rows?.[0]?.total_count ?? 0) };
}
