import type { LearningPreference, LocationVisibility, RequestPermission, ReportReason } from '@/types';
export const PREFERENCE_LABELS: Record<LearningPreference, string> = {
  one_on_one: '1-on-1 sessions', group: 'Group learning', project_based: 'Project-based', async: 'Async / self-paced', live_sessions: 'Live sessions',
};
export const LOCATION_LABELS: Record<LocationVisibility, { title: string; text: string }> = {
  city: { title: 'City', text: 'Show your city and country (e.g. Tirupati, India).' },
  country: { title: 'Country only', text: 'Show only your country.' },
  hidden: { title: 'Hidden', text: 'Do not show any location on your profile.' },
};
export const REQUEST_PERMISSION_LABELS: Record<RequestPermission, string> = {
  everyone: 'Everyone', matching_skills: 'Matching skills', nobody: 'Nobody',
};
export const REPORT_REASONS: Record<ReportReason, string> = {
  spam: 'Spam', harassment: 'Harassment', inappropriate: 'Inappropriate content', impersonation: 'Impersonation', other: 'Other',
};
export const COMMUNITY_CATEGORIES = ['Programming', 'Design', 'AI & ML', 'Video & Media', 'Marketing', 'Writing', 'Business', 'Communication', 'Academics', 'Personal Growth', 'Other'];
