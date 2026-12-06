export type Level = 'beginner' | 'intermediate' | 'advanced';
export type LocationVisibility = 'city' | 'country' | 'hidden';
export type RequestPermission = 'everyone' | 'matching_skills' | 'nobody';
export type LearningPreference = 'one_on_one' | 'group' | 'project_based' | 'async' | 'live_sessions';

export interface Profile {
  id: string;
  full_name: string;
  username: string;
  bio: string;
  country: string;
  city: string;
  region: string;
  profession: string;
  education: string;
  experience_level: Level;
  learning_goals: string;
  learning_preferences: LearningPreference[];
  avatar_path: string | null;
  discoverable: boolean;
  location_visibility: LocationVisibility;
  request_permission: RequestPermission;
  onboarding_step: number;
  onboarding_completed: boolean;
  created_at: string;
  updated_at: string;
}

export type ProfileUpdate = Partial<Omit<Profile, 'id' | 'created_at' | 'updated_at'>>;

export interface Skill { id: string; name: string; slug: string; category: string }
export interface Language { id: string; code: string; name: string }

/** Own profile + related sets, loaded together. */
export interface FullProfile extends Profile {
  skills: Skill[];
  learning: Skill[];
  languages: Language[];
}

export type RequestState = 'none' | 'pending_out' | 'pending_in' | 'connected';

export interface PersonResult {
  id: string; full_name: string; username: string; bio: string; profession: string;
  experience_level: Level; location: string | null; avatar_path: string | null; created_at: string;
  skills_known: string[]; skills_wanted: string[]; languages: string[];
  request_state: RequestState; can_request: boolean; total_count: number;
}

export interface PublicProfile {
  id: string; full_name: string; username: string; bio: string; country: string; location: string | null;
  profession: string; education: string; experience_level: Level; learning_goals: string;
  avatar_path: string | null; created_at: string; skills_known: string[]; skills_wanted: string[];
  languages: string[]; request_state: RequestState; can_request: boolean; is_blocked_by_me: boolean;
}

export interface SkillPost {
  id: string; kind: 'offer' | 'need'; title: string; description: string; skill_id: string; skill_name: string;
  created_at: string; author_id: string; author_name: string; author_username: string;
  author_avatar: string | null; is_mine: boolean; total_count: number;
}

export interface ProjectRow {
  id: string; title: string; description: string; status: string; team_size: number; created_at: string;
  owner_id: string; owner_name: string; owner_username: string; skills: string[]; member_count: number;
  my_status: 'pending' | 'active' | 'declined' | null; my_role: 'owner' | 'member' | null; total_count: number;
}

export interface CommunityRow {
  id: string; name: string; description: string; category: string; created_at: string; owner_id: string;
  member_count: number; is_member: boolean; my_role: 'owner' | 'member' | null; total_count: number;
}

export interface RequestRow {
  id: string; direction: 'incoming' | 'outgoing'; kind: 'exchange' | 'connect';
  status: 'pending' | 'accepted' | 'declined' | 'cancelled'; message: string; created_at: string;
  offered_skill: string | null; requested_skill: string | null;
  other_id: string; other_name: string; other_username: string; other_avatar: string | null;
}

export interface ProjectJoinRequest {
  member_id: string; project_id: string; project_title: string; user_id: string;
  full_name: string; username: string; avatar_path: string | null; created_at: string;
}

export interface ConversationRow {
  id: string; kind: 'exchange' | 'direct' | 'project'; project_id: string | null; project_title: string | null;
  other_id: string | null; other_name: string | null; other_username: string | null; other_avatar: string | null;
  offered_skill: string | null; requested_skill: string | null;
  last_message: string | null; last_sender_id: string | null; last_message_at: string;
  unread_count: number; can_message: boolean; created_at: string;
}

export interface Message { id: string; conversation_id: string; sender_id: string | null; body: string; created_at: string }

export interface ProfileCard {
  id: string; full_name: string; username: string; avatar_path: string | null;
  profession: string; bio: string; experience_level: Level; location: string | null;
}

export type NotificationType =
  | 'skill_request' | 'request_accepted' | 'request_declined'
  | 'project_join_request' | 'project_join_accepted' | 'project_join_declined';

export interface NotificationRow {
  id: string; user_id: string; actor_id: string | null; type: NotificationType;
  entity_id: string | null; read_at: string | null; created_at: string;
}

export interface ActivityRow {
  id: string; type: string; entity_type: string | null; entity_id: string | null; summary: string; created_at: string;
}

export type SavedType = 'profile' | 'project' | 'community' | 'skill_offer' | 'skill_need';
export interface SavedItem { id: string; item_type: SavedType; item_id: string; title: string | null; subtitle: string | null; link: string | null; created_at: string }

export interface BlockedUser { user_id: string; full_name: string; username: string; avatar_path: string | null; blocked_at: string }

export type ReportReason = 'spam' | 'harassment' | 'inappropriate' | 'impersonation' | 'other';
