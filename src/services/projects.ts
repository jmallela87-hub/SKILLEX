import { supabase } from '@/lib/supabase';
import { unwrap } from '@/lib/errors';
import type { ProjectJoinRequest } from '@/types';

export async function createProject(title: string, description: string, teamSize: number, skills: string[]) {
  return unwrap(await supabase.rpc('create_project', {
    p_title: title, p_description: description, p_team_size: teamSize, p_skill_names: skills,
  })) as string;
}
export async function requestJoinProject(id: string) { unwrap(await supabase.rpc('request_join_project', { p_project: id })); }
export async function leaveProject(id: string) { unwrap(await supabase.rpc('leave_project', { p_project: id })); }
export async function getJoinRequests(): Promise<ProjectJoinRequest[]> {
  return (unwrap(await supabase.rpc('get_project_join_requests')) as ProjectJoinRequest[]) ?? [];
}
export async function respondJoin(memberId: string, accept: boolean) {
  unwrap(await supabase.rpc('respond_project_join', { p_member: memberId, p_accept: accept }));
}
export async function setProjectStatus(id: string, status: 'open' | 'in_progress' | 'completed' | 'archived') {
  unwrap(await supabase.from('projects').update({ status }).eq('id', id));
}
