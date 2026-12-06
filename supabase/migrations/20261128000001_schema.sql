-- SKILLEX MVP — 0001 core schema
-- Tables, constraints, indexes, timestamps. RLS lives in 0003; functions in 0002.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Reference data
-- ---------------------------------------------------------------------------
create table public.skills (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 1 and 60),
  slug        text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  category    text not null default 'Other' check (char_length(category) between 1 and 40),
  is_seeded   boolean not null default false,
  created_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index skills_category_idx on public.skills (category);
create index skills_name_lower_idx on public.skills (lower(name));

create table public.languages (
  id    uuid primary key default gen_random_uuid(),
  code  text not null unique check (code ~ '^[a-z]{2,3}$'),
  name  text not null unique
);

-- ---------------------------------------------------------------------------
-- Profiles (1:1 with auth.users). Passwords are never stored here —
-- Supabase Auth owns credentials (bcrypt-hashed in auth.users).
-- Location is city/region text only; no street address column exists.
-- ---------------------------------------------------------------------------
create table public.profiles (
  id                   uuid primary key references auth.users(id) on delete cascade,
  full_name            text not null default '' check (char_length(full_name) <= 80),
  username             text not null unique check (username ~ '^[a-z0-9_]{3,24}$'),
  bio                  text not null default '' check (char_length(bio) <= 280),
  country              text not null default '' check (char_length(country) <= 60),
  city                 text not null default '' check (char_length(city) <= 60),
  region               text not null default '' check (char_length(region) <= 60),
  profession           text not null default '' check (char_length(profession) <= 80),
  education            text not null default '' check (char_length(education) <= 120),
  experience_level     text not null default 'beginner'
                         check (experience_level in ('beginner','intermediate','advanced')),
  learning_goals       text not null default '' check (char_length(learning_goals) <= 500),
  learning_preferences text[] not null default '{}'
                         check (learning_preferences <@ array['one_on_one','group','project_based','async','live_sessions']::text[]),
  avatar_path          text check (avatar_path is null or char_length(avatar_path) <= 300),
  -- privacy
  discoverable         boolean not null default true,
  location_visibility  text not null default 'city'
                         check (location_visibility in ('city','country','hidden')),
  request_permission   text not null default 'everyone'
                         check (request_permission in ('everyone','matching_skills','nobody')),
  -- onboarding
  onboarding_step      smallint not null default 1 check (onboarding_step between 1 and 5),
  onboarding_completed boolean not null default false,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
create index profiles_discoverable_idx on public.profiles (discoverable) where onboarding_completed;
create index profiles_country_idx on public.profiles (lower(country));
create index profiles_city_idx on public.profiles (lower(city));
create index profiles_level_idx on public.profiles (experience_level);

-- Skills a user knows
create table public.user_skills (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles(id) on delete cascade,
  skill_id   uuid not null references public.skills(id) on delete cascade,
  level      text not null default 'intermediate' check (level in ('beginner','intermediate','advanced')),
  created_at timestamptz not null default now(),
  unique (user_id, skill_id)
);
create index user_skills_skill_idx on public.user_skills (skill_id);

-- Skills a user wants to learn
create table public.learning_interests (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles(id) on delete cascade,
  skill_id   uuid not null references public.skills(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, skill_id)
);
create index learning_interests_skill_idx on public.learning_interests (skill_id);

-- Languages a user speaks (join table to reference `languages`)
create table public.user_languages (
  user_id     uuid not null references public.profiles(id) on delete cascade,
  language_id uuid not null references public.languages(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (user_id, language_id)
);
create index user_languages_language_idx on public.user_languages (language_id);

-- ---------------------------------------------------------------------------
-- Skill needs / offers (posts from Home quick actions)
-- ---------------------------------------------------------------------------
create table public.skill_needs (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  skill_id    uuid not null references public.skills(id) on delete restrict,
  title       text not null check (char_length(title) between 3 and 100),
  description text not null default '' check (char_length(description) <= 1000),
  status      text not null default 'open' check (status in ('open','closed')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index skill_needs_user_idx on public.skill_needs (user_id);
create index skill_needs_skill_idx on public.skill_needs (skill_id) where status = 'open';
create index skill_needs_created_idx on public.skill_needs (created_at desc);

create table public.skill_offers (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  skill_id    uuid not null references public.skills(id) on delete restrict,
  title       text not null check (char_length(title) between 3 and 100),
  description text not null default '' check (char_length(description) <= 1000),
  status      text not null default 'open' check (status in ('open','closed')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index skill_offers_user_idx on public.skill_offers (user_id);
create index skill_offers_skill_idx on public.skill_offers (skill_id) where status = 'open';
create index skill_offers_created_idx on public.skill_offers (created_at desc);

-- ---------------------------------------------------------------------------
-- Skill requests (exchange or connect). Accepting creates a conversation.
-- ---------------------------------------------------------------------------
create table public.skill_requests (
  id                 uuid primary key default gen_random_uuid(),
  sender_id          uuid not null references public.profiles(id) on delete cascade,
  receiver_id        uuid not null references public.profiles(id) on delete cascade,
  kind               text not null check (kind in ('exchange','connect')),
  offered_skill_id   uuid references public.skills(id) on delete set null,
  requested_skill_id uuid references public.skills(id) on delete set null,
  message            text not null default '' check (char_length(message) <= 500),
  status             text not null default 'pending'
                       check (status in ('pending','accepted','declined','cancelled')),
  responded_at       timestamptz,
  created_at         timestamptz not null default now(),
  check (sender_id <> receiver_id),
  check (kind = 'connect' or (offered_skill_id is not null and requested_skill_id is not null))
);
-- Only one open request per direction between two people.
create unique index skill_requests_one_pending_idx
  on public.skill_requests (sender_id, receiver_id) where status = 'pending';
create index skill_requests_receiver_idx on public.skill_requests (receiver_id, status);
create index skill_requests_sender_idx on public.skill_requests (sender_id, status);

-- ---------------------------------------------------------------------------
-- Projects
-- ---------------------------------------------------------------------------
create table public.projects (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references public.profiles(id) on delete cascade,
  title       text not null check (char_length(title) between 3 and 100),
  description text not null default '' check (char_length(description) <= 2000),
  status      text not null default 'open' check (status in ('open','in_progress','completed','archived')),
  team_size   smallint not null default 4 check (team_size between 2 and 50),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index projects_owner_idx on public.projects (owner_id);
create index projects_status_created_idx on public.projects (status, created_at desc);

create table public.project_skills (
  project_id uuid not null references public.projects(id) on delete cascade,
  skill_id   uuid not null references public.skills(id) on delete cascade,
  primary key (project_id, skill_id)
);
create index project_skills_skill_idx on public.project_skills (skill_id);

create table public.project_members (
  id         uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  role       text not null default 'member' check (role in ('owner','member')),
  status     text not null default 'pending' check (status in ('pending','active','declined')),
  created_at timestamptz not null default now(),
  unique (project_id, user_id)
);
create index project_members_user_idx on public.project_members (user_id, status);

-- ---------------------------------------------------------------------------
-- Communities
-- ---------------------------------------------------------------------------
create table public.communities (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references public.profiles(id) on delete cascade,
  name        text not null unique check (char_length(name) between 3 and 60),
  description text not null default '' check (char_length(description) <= 1000),
  category    text not null default 'Other' check (char_length(category) between 1 and 40),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index communities_category_idx on public.communities (category);
create index communities_created_idx on public.communities (created_at desc);

create table public.community_members (
  community_id uuid not null references public.communities(id) on delete cascade,
  user_id      uuid not null references public.profiles(id) on delete cascade,
  role         text not null default 'member' check (role in ('owner','member')),
  joined_at    timestamptz not null default now(),
  primary key (community_id, user_id)
);
create index community_members_user_idx on public.community_members (user_id);

-- ---------------------------------------------------------------------------
-- Conversations & messages
-- A conversation exists only because of an accepted skill request or a project.
-- ---------------------------------------------------------------------------
create table public.conversations (
  id               uuid primary key default gen_random_uuid(),
  kind             text not null check (kind in ('exchange','direct','project')),
  skill_request_id uuid unique references public.skill_requests(id) on delete set null,
  project_id       uuid unique references public.projects(id) on delete cascade,
  last_message_at  timestamptz,
  created_at       timestamptz not null default now(),
  check ((kind = 'project') = (project_id is not null))
);

create table public.conversation_members (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id         uuid not null references public.profiles(id) on delete cascade,
  last_read_at    timestamptz not null default now(),
  joined_at       timestamptz not null default now(),
  primary key (conversation_id, user_id)
);
create index conversation_members_user_idx on public.conversation_members (user_id);

create table public.messages (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id       uuid references public.profiles(id) on delete set null,
  body            text not null check (char_length(btrim(body)) between 1 and 4000),
  created_at      timestamptz not null default now()
);
create index messages_conversation_created_idx on public.messages (conversation_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Notifications, safety, saved items, activity
-- ---------------------------------------------------------------------------
create table public.notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles(id) on delete cascade,
  actor_id   uuid references public.profiles(id) on delete set null,
  type       text not null check (type in (
               'skill_request','request_accepted','request_declined',
               'project_join_request','project_join_accepted','project_join_declined')),
  entity_id  uuid,
  read_at    timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_created_idx on public.notifications (user_id, created_at desc);
create index notifications_unread_idx on public.notifications (user_id) where read_at is null;

create table public.blocked_users (
  blocker_id uuid not null references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index blocked_users_blocked_idx on public.blocked_users (blocked_id);

-- Reports go to moderators (service role / dashboard). Reporters can only insert/see their own.
create table public.user_reports (
  id          uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  reported_id uuid not null references public.profiles(id) on delete cascade,
  reason      text not null check (reason in ('spam','harassment','inappropriate','impersonation','other')),
  details     text not null default '' check (char_length(details) <= 1000),
  status      text not null default 'open' check (status in ('open','reviewed','dismissed')),
  created_at  timestamptz not null default now(),
  check (reporter_id <> reported_id)
);
create index user_reports_reported_idx on public.user_reports (reported_id);

create table public.saved_items (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles(id) on delete cascade,
  item_type  text not null check (item_type in ('profile','project','community','skill_offer','skill_need')),
  item_id    uuid not null,
  created_at timestamptz not null default now(),
  unique (user_id, item_type, item_id)
);
create index saved_items_user_idx on public.saved_items (user_id, created_at desc);

create table public.user_activity (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  type        text not null check (type in (
                'profile_completed','request_sent','request_accepted','request_declined',
                'request_received_accepted','project_created','project_joined',
                'community_created','community_joined','skill_need_posted','skill_offer_posted')),
  entity_type text check (entity_type in ('skill_request','project','community','skill_need','skill_offer','profile')),
  entity_id   uuid,
  summary     text not null default '' check (char_length(summary) <= 200),
  created_at  timestamptz not null default now()
);
create index user_activity_user_created_idx on public.user_activity (user_id, created_at desc);
