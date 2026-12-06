# SKILLEX — MVP

A skill-exchange and collaboration platform: learn, teach, exchange skills, build projects and join communities.
Built with **React 18 + Vite + TypeScript + Tailwind CSS + Lucide React + Supabase** (Auth, Postgres + RLS, Realtime, Storage).

> Status: feature-complete MVP. See [`docs/TESTING.md`](docs/TESTING.md) for exactly what was and was not tested.

## Features
| Area | What works |
|---|---|
| Landing | 7 sections (Hero, Core Values, How It Works, What You Can Do, Why SKILLEX, CTA, Footer); nav anchors; Get Started → auth |
| Auth | Supabase email/password sign-up (full name, username, email, password) & login, validation, loading/error states, email-verification screen + resend, session restore, logout. No social logins. |
| Onboarding | 5 full-page steps, Next/Back, saved to Supabase after every step, resumes where you left off, "Profile Completed" → dashboard. Completed users never see it again. |
| Dashboard shell | Exactly 5 nav items (Home, Explore, Messages, My Profile, Settings), global search, notifications panel, profile menu, mobile bottom nav |
| Home | Personal welcome, 4 action cards (AI Hub is a disabled "Coming soon" entry point only), quick actions (post need / offer skill / create project), interests, real activity, profile summary |
| Explore | People / Skills (offers & needs) / Projects / Communities from the database; search; filters (can-teach / wants-to-learn, skills, experience, visible location, language); sort; pagination; Skill Exchange / Connect / Save / Report / Block; join projects & communities |
| Messages | All / Requests / Exchanges / Projects tabs; send, accept, decline, cancel requests; project join approvals; conversations only after acceptance (enforced in DB); realtime delivery via Supabase Realtime; timestamps, day dividers, unread counts, conversation search, load older; block & report |
| My Profile | Skill Passport with avatar upload (Supabase Storage), editable fields, Overview/Skills/Learning/Activity/Saved tabs, completeness checklist, View Public Profile, Share Profile |
| Settings | Account (read-only email, change password with re-verification, created date, permanent delete), Privacy & Visibility (discovery toggle, city-only location visibility, request permissions, blocked users, data export), About SKILLEX (mission, version, guidelines, terms, privacy, contact), Log Out with confirmation |

## Quick start
```bash
npm install
cp .env.example .env.local     # fill in your Supabase URL + anon key
npm run dev                    # http://localhost:5173
```
Without Supabase env vars the landing page renders, but auth and every app screen show a "Supabase isn't configured" notice. Nothing is faked.

## Supabase setup
1. Create a project at supabase.com (or run `supabase start` locally with the Supabase CLI + Docker).
2. **Run the migrations in order**, in the SQL Editor or with `supabase db push` (copy `supabase/migrations` into your CLI project):
   - `20261128000001_schema.sql`: tables, constraints, indexes
   - `20261128000002_functions.sql`: triggers + RPC functions
   - `20261128000003_rls.sql`: Row Level Security policies and grants
   - `20261128000004_storage_realtime.sql`: `avatars` bucket + policies; adds `messages` and `notifications` to Realtime
   - `20261128000005_seed_reference.sql`: skills and languages only (no users or conversations)
3. **Auth → URL Configuration**: set the Site URL (e.g. `http://localhost:5173`) and add `http://localhost:5173/auth/callback` (plus your production URL) to Redirect URLs.
4. **Auth → Providers → Email**: keep "Confirm email" ON for production. The app shows a "Check your email" screen and handles the callback.
5. Copy **Project URL** and the **anon public** key into `.env.local`. Never put the `service_role` key in the frontend.
6. Optional: `VITE_CONTACT_EMAIL` for the Contact Us page.

## Scripts
| Command | Purpose |
|---|---|
| `npm run dev` | Dev server |
| `npm run build` | Type-check + production build into `dist/` |
| `npm test` | Unit tests (the E2E suite is skipped unless enabled) |
| `E2E=1 VITE_SUPABASE_URL=… VITE_SUPABASE_ANON_KEY=… npx vitest run tests/e2e` | Two/three-account E2E against a **disposable** Supabase with email autoconfirm |
| `PGHOST=… PGUSER=postgres ./supabase/tests/run_local.sh` | Migrations + 71 RLS/flow tests on a throwaway local Postgres |

## Project structure
```
src/
  components/  ui/ (Button, Field, Modal, Menu, Toast, SkillInput, …)  layout/ (shell, guards)
               landing/  auth/  modals/
  hooks/       useAuth (session + profile), useBadges (realtime counts), useAsync, useLogout, useDebounce
  lib/         supabase client, validation, errors, format, content, options
  pages/       Landing, onboarding/, Home, Explore, Messages, MyProfile, PublicProfile, settings/
  services/    auth, profiles, explore, requests, messages, projects, communities, posts, social, storage, account
  types/       domain types
supabase/
  migrations/  SQL (schema, functions, RLS, storage/realtime, seed)
  tests/       local shim + RLS test suite
docs/          DATABASE.md, SECURITY.md, TESTING.md
tests/         unit tests + e2e/
```

## Known limitations
- **AI Hub** is a disabled UI entry point only, as specified.
- **Realtime and Storage were not exercised against live Supabase services** (see TESTING.md). The code uses the standard supabase-js APIs, and the policies are in the migrations.
- Terms & Privacy texts are templates and need legal review before launch.
- Moderation of reports needs the Supabase dashboard or service role (no admin UI in scope).
- Landing footer social icons from the mockup were omitted because no real profile URLs exist (no dead links).
- Message read receipts (double ticks in the mockup) and call/video buttons were not built; they were outside the spec, and fake controls are forbidden.
