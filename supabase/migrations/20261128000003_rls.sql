-- SKILLEX MVP — 0003 Row Level Security & privileges
-- Principle: RLS enabled on every table. Direct table access is limited to a
-- user's own rows; reads of other people go through masked definer functions.

alter table public.skills               enable row level security;
alter table public.languages            enable row level security;
alter table public.profiles             enable row level security;
alter table public.user_skills          enable row level security;
alter table public.learning_interests   enable row level security;
alter table public.user_languages       enable row level security;
alter table public.skill_needs          enable row level security;
alter table public.skill_offers         enable row level security;
alter table public.skill_requests       enable row level security;
alter table public.projects             enable row level security;
alter table public.project_skills       enable row level security;
alter table public.project_members      enable row level security;
alter table public.communities          enable row level security;
alter table public.community_members    enable row level security;
alter table public.conversations        enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages             enable row level security;
alter table public.notifications        enable row level security;
alter table public.blocked_users        enable row level security;
alter table public.user_reports         enable row level security;
alter table public.saved_items          enable row level security;
alter table public.user_activity        enable row level security;

-- Start from zero for API roles, then grant precisely.
revoke all on all tables in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Reference data: readable by signed-in users; writes only via get_or_create_skill
-- ---------------------------------------------------------------------------
grant select on public.skills, public.languages to authenticated;
create policy skills_read on public.skills for select to authenticated using (true);
create policy languages_read on public.languages for select to authenticated using (true);

-- ---------------------------------------------------------------------------
-- Profiles: own row only (others via get_public_profile / search_people / get_profile_cards)
-- Column-level grant stops users changing id, created_at, onboarding bookkeeping is allowed.
-- ---------------------------------------------------------------------------
grant select on public.profiles to authenticated;
grant update (full_name, username, bio, country, city, region, profession, education,
              experience_level, learning_goals, learning_preferences, avatar_path,
              discoverable, location_visibility, request_permission,
              onboarding_step, onboarding_completed)
  on public.profiles to authenticated;
create policy profiles_select_own on public.profiles for select to authenticated
  using (id = auth.uid());
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- ---------------------------------------------------------------------------
-- Profile sets: readable when the owner's profile is viewable; written via RPCs
-- ---------------------------------------------------------------------------
grant select on public.user_skills, public.learning_interests, public.user_languages to authenticated;
create policy user_skills_read on public.user_skills for select to authenticated
  using (public.can_view_profile(user_id));
create policy learning_interests_read on public.learning_interests for select to authenticated
  using (public.can_view_profile(user_id));
create policy user_languages_read on public.user_languages for select to authenticated
  using (public.can_view_profile(user_id));

-- ---------------------------------------------------------------------------
-- Skill needs / offers: owner full control; others read open posts of viewable profiles
-- ---------------------------------------------------------------------------
grant select, insert, delete on public.skill_needs, public.skill_offers to authenticated;
grant update (title, description, status) on public.skill_needs, public.skill_offers to authenticated;

create policy skill_needs_read on public.skill_needs for select to authenticated
  using (user_id = auth.uid() or (status = 'open' and public.can_view_profile(user_id)));
create policy skill_needs_insert on public.skill_needs for insert to authenticated
  with check (user_id = auth.uid());
create policy skill_needs_update on public.skill_needs for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy skill_needs_delete on public.skill_needs for delete to authenticated
  using (user_id = auth.uid());

create policy skill_offers_read on public.skill_offers for select to authenticated
  using (user_id = auth.uid() or (status = 'open' and public.can_view_profile(user_id)));
create policy skill_offers_insert on public.skill_offers for insert to authenticated
  with check (user_id = auth.uid());
create policy skill_offers_update on public.skill_offers for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy skill_offers_delete on public.skill_offers for delete to authenticated
  using (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Skill requests: participants read; all writes via send/respond/cancel RPCs
-- ---------------------------------------------------------------------------
grant select on public.skill_requests to authenticated;
create policy skill_requests_read on public.skill_requests for select to authenticated
  using (sender_id = auth.uid() or receiver_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Projects: listings readable by signed-in users (unless blocked); owner edits
-- ---------------------------------------------------------------------------
grant select on public.projects, public.project_skills, public.project_members to authenticated;
grant update (title, description, status, team_size) on public.projects to authenticated;
grant delete on public.projects to authenticated;
grant insert, delete on public.project_skills to authenticated;

create policy projects_read on public.projects for select to authenticated
  using (not public.is_blocked_between(auth.uid(), owner_id));
create policy projects_update_owner on public.projects for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy projects_delete_owner on public.projects for delete to authenticated
  using (owner_id = auth.uid());

create policy project_skills_read on public.project_skills for select to authenticated using (true);
create policy project_skills_owner_insert on public.project_skills for insert to authenticated
  with check (public.is_project_owner(project_id));
create policy project_skills_owner_delete on public.project_skills for delete to authenticated
  using (public.is_project_owner(project_id));

create policy project_members_read on public.project_members for select to authenticated
  using (user_id = auth.uid() or public.is_project_owner(project_id) or public.is_project_member(project_id));

-- ---------------------------------------------------------------------------
-- Communities: readable by signed-in users; owner edits; users join/leave themselves
-- ---------------------------------------------------------------------------
grant select on public.communities, public.community_members to authenticated;
grant update (description, category) on public.communities to authenticated;
grant delete on public.communities to authenticated;
grant insert, delete on public.community_members to authenticated;

create policy communities_read on public.communities for select to authenticated using (true);
create policy communities_update_owner on public.communities for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy communities_delete_owner on public.communities for delete to authenticated
  using (owner_id = auth.uid());

create policy community_members_read on community_members for select to authenticated using (true);
create policy community_members_join_self on public.community_members for insert to authenticated
  with check (user_id = auth.uid() and role = 'member');
create policy community_members_leave_self on public.community_members for delete to authenticated
  using (user_id = auth.uid() and role <> 'owner');

-- ---------------------------------------------------------------------------
-- Conversations & messages: members only. No client-side creation of
-- conversations or memberships (only accepted requests / projects create them).
-- ---------------------------------------------------------------------------
grant select on public.conversations, public.conversation_members to authenticated;
grant select, insert on public.messages to authenticated;

create policy conversations_member_read on public.conversations for select to authenticated
  using (public.is_conversation_member(id));
create policy conversation_members_read on public.conversation_members for select to authenticated
  using (public.is_conversation_member(conversation_id));
create policy messages_member_read on public.messages for select to authenticated
  using (public.is_conversation_member(conversation_id));
create policy messages_member_insert on public.messages for insert to authenticated
  with check (sender_id = auth.uid() and public.can_message(conversation_id));

-- ---------------------------------------------------------------------------
-- Notifications: own only; may mark read / delete; created only by RPCs
-- ---------------------------------------------------------------------------
grant select, delete on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
create policy notifications_own_read on public.notifications for select to authenticated
  using (user_id = auth.uid());
create policy notifications_own_update on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy notifications_own_delete on public.notifications for delete to authenticated
  using (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Blocks & reports
-- ---------------------------------------------------------------------------
grant select, delete on public.blocked_users to authenticated;
create policy blocked_users_own_read on public.blocked_users for select to authenticated
  using (blocker_id = auth.uid());
create policy blocked_users_own_delete on public.blocked_users for delete to authenticated
  using (blocker_id = auth.uid());

grant select, insert on public.user_reports to authenticated;
create policy user_reports_own_read on public.user_reports for select to authenticated
  using (reporter_id = auth.uid());
create policy user_reports_insert on public.user_reports for insert to authenticated
  with check (reporter_id = auth.uid() and status = 'open');

-- ---------------------------------------------------------------------------
-- Saved items & activity
-- ---------------------------------------------------------------------------
grant select, insert, delete on public.saved_items to authenticated;
create policy saved_items_own_read on public.saved_items for select to authenticated
  using (user_id = auth.uid());
create policy saved_items_own_insert on public.saved_items for insert to authenticated
  with check (user_id = auth.uid());
create policy saved_items_own_delete on public.saved_items for delete to authenticated
  using (user_id = auth.uid());

grant select on public.user_activity to authenticated;
create policy user_activity_own_read on public.user_activity for select to authenticated
  using (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Function execute grants (authenticated only, except username check for signup)
-- ---------------------------------------------------------------------------
grant execute on function public.is_username_available(text) to anon, authenticated;
grant execute on function
  public.is_blocked_between(uuid, uuid), public.is_conversation_member(uuid),
  public.shares_conversation(uuid, uuid), public.is_project_owner(uuid),
  public.is_project_member(uuid), public.can_view_profile(uuid),
  public.location_label(public.profiles), public.slugify(text),
  public.get_or_create_skill(text), public.set_my_skills(text[]),
  public.set_my_learning_interests(text[]), public.set_my_languages(uuid[]),
  public.get_profile_cards(uuid[]), public.request_state(uuid), public.can_send_request(uuid),
  public.get_public_profile(text),
  public.search_people(text, uuid[], text, text[], text, uuid, text, int, int),
  public.list_visible_locations(),
  public.list_skill_posts(text, text, uuid[], int, int),
  public.send_skill_request(uuid, text, uuid, uuid, text),
  public.respond_skill_request(uuid, boolean), public.cancel_skill_request(uuid),
  public.get_my_requests(), public.can_message(uuid), public.get_my_conversations(),
  public.mark_conversation_read(uuid), public.get_unread_message_count(),
  public.create_project(text, text, int, text[]),
  public.list_projects(text, uuid[], boolean, int, int),
  public.request_join_project(uuid), public.get_project_join_requests(),
  public.respond_project_join(uuid, boolean), public.leave_project(uuid),
  public.create_community(text, text, text),
  public.list_communities(text, text, int, int),
  public.block_user(uuid), public.get_blocked_users(), public.get_my_saved_items(),
  public.delete_my_account()
to authenticated;
