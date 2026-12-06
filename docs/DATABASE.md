# SKILLEX database architecture

PostgreSQL on Supabase. All primary keys are UUIDs (`gen_random_uuid()`), apart from pure join tables, which use composite keys. Every table has RLS enabled.

## Entity overview
```
auth.users 1─1 profiles ─┬─< user_skills >── skills (reference, seeded + user-created)
                         ├─< learning_interests >── skills
                         ├─< user_languages >── languages (reference, seeded)
                         ├─< skill_offers >── skills
                         ├─< skill_needs  >── skills
                         ├─< skill_requests (sender/receiver) ──1 conversations (on accept)
                         ├─< projects ─┬─< project_skills >── skills
                         │             ├─< project_members
                         │             └─1 conversations (kind=project)
                         ├─< communities ─< community_members
                         ├─< conversation_members >── conversations ─< messages
                         ├─< notifications · blocked_users · user_reports · saved_items · user_activity
```

## Tables
| Table | Purpose | Key constraints |
|---|---|---|
| `profiles` | 1:1 with `auth.users`; profile, privacy settings, onboarding progress | username `^[a-z0-9_]{3,24}$` unique; length checks; enums for level, `location_visibility` (city/country/hidden), `request_permission` (everyone/matching_skills/nobody); `onboarding_step` 1–5. **No password column and no address column.** |
| `skills` | Reference catalogue | unique `slug`; created via `get_or_create_skill()` only |
| `languages` | Reference list | unique `code`, `name` |
| `user_skills` / `learning_interests` | Skills known / wanted | unique (user, skill) |
| `user_languages` | Languages spoken | PK (user, language). Added beyond the spec list because a many-to-many needs a join table |
| `skill_offers` / `skill_needs` | Posts from Home quick actions | status open/closed |
| `skill_requests` | Exchange or connect requests | status pending/accepted/declined/cancelled; sender ≠ receiver; exchange requires both skills; **partial unique index: one pending request per direction** |
| `projects`, `project_skills`, `project_members` | Team projects | member role owner/member, status pending/active/declined; unique (project, user) |
| `communities`, `community_members` | Interest groups | unique name; PK (community, user) |
| `conversations` | Created only by accepted requests or project creation | kind exchange/direct/project; `project_id` set iff kind=project; unique `skill_request_id` |
| `conversation_members` | Membership + `last_read_at` (drives unread counts) | PK (conversation, user) |
| `messages` | Chat messages | body 1–4000 chars (trimmed); `sender_id` set to null when the sender deletes their account |
| `notifications` | Request/join events | typed enum; written only by server functions |
| `blocked_users` | Blocks | PK (blocker, blocked), no self-block |
| `user_reports` | Abuse reports for moderators | reason enum; reporters see only their own |
| `saved_items` | Bookmarks (profile/project/community/offer/need) | unique (user, type, item) |
| `user_activity` | Real activity feed | written by triggers/functions only |

## Why functions and triggers are used
- `handle_new_user` (trigger on `auth.users`) creates the profile inside the sign-up transaction.
- Multi-table actions are single atomic `SECURITY DEFINER` RPCs that check `auth.uid()` themselves: `send_skill_request`, `respond_skill_request` (creates the conversation and members on accept), `create_project`, `respond_project_join`, `block_user`, `delete_my_account`.
- Reads of *other* users go through masked definer functions (`search_people`, `get_public_profile`, `get_profile_cards`, `list_*`), so location visibility, discovery and blocks are enforced in one place. The `profiles` table itself is readable only for your own row.
- `set_my_skills` / `set_my_learning_interests` / `set_my_languages` replace sets atomically and resolve skill names to IDs.
- Activity triggers populate `user_activity` from real events only.

## Indexes
Foreign-key lookups, `(conversation_id, created_at desc)` for messages, `(user_id, created_at desc)` for notifications and activity, partial indexes for open posts and unread notifications, and lower-case indexes for city/country/skill name.
