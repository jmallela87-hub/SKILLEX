import { supabase } from '@/lib/supabase';
import { unwrap } from '@/lib/errors';

export interface SkillExchangeStatus {
  request_id: string;
  status: string;
  verified_completed_at: string | null;
  my_confirmed: boolean;
  partner_confirmed: boolean;
  my_rated: boolean;
}

export interface SkillExchangeReview {
  id: string;
  rating: number;
  review: string;
  created_at: string;
  reviewer_name: string;
  reviewer_username: string;
  reviewer_avatar: string | null;
}

export interface ProfileSkillRatings {
  average: number;
  count: number;
  reviews: SkillExchangeReview[];
}

export interface RateableCollaboration {
  source_type: 'exchange' | 'project';
  source_id: string;
  source_title: string;
  completed_at: string;
  already_rated: boolean;
}

export interface VerifiedSkill { skill_id: string; skill_name: string; verification_count: number; latest_verified_at: string }

export async function getSkillExchangeStatus(conversationId: string): Promise<SkillExchangeStatus | null> {
  const rows = unwrap(await supabase.rpc('get_skill_exchange_status', { p_conversation: conversationId })) as SkillExchangeStatus[];
  return rows?.[0] ?? null;
}

export async function confirmSkillExchange(requestId: string): Promise<string | null> {
  return unwrap(await supabase.rpc('confirm_skill_exchange', { p_request: requestId })) as string | null;
}

export async function getProfileRatingContext(profileId: string): Promise<RateableCollaboration[]> {
  return (unwrap(await supabase.rpc('get_profile_rating_context', { p_reviewee: profileId })) as RateableCollaboration[]) ?? [];
}

export async function submitProfileRating(input: { sourceType: 'exchange' | 'project'; sourceId: string; revieweeId: string; rating: number; review: string }): Promise<void> {
  unwrap(await supabase.rpc('submit_profile_rating', {
    p_source_type: input.sourceType,
    p_source_id: input.sourceId,
    p_reviewee: input.revieweeId,
    p_rating: input.rating,
    p_review: input.review,
  }));
}

export async function getProfileSkillRatings(profileId: string): Promise<ProfileSkillRatings> {
  const data = unwrap(await supabase.rpc('get_profile_skill_ratings', { p_profile: profileId })) as ProfileSkillRatings | null;
  return data ?? { average: 0, count: 0, reviews: [] };
}

export async function getProfileVerifiedSkills(profileId: string): Promise<VerifiedSkill[]> {
  return (unwrap(await supabase.rpc('get_profile_verified_skills', { p_profile: profileId })) as VerifiedSkill[]) ?? [];
}
