# Testing report

Everything below was **actually executed** in the build environment on 2026-11-28. Nothing listed as passed was assumed.

## Environments used
1. **Local PostgreSQL 16 + Supabase shim** (`supabase/tests/00_supabase_shim.sql`). Fake `auth.users`/`auth.uid()` and storage tables, used to test RLS logic directly with simulated JWT claims.
2. **Local "Supabase-equivalent" stack**: the official **Supabase Auth (GoTrue v2.170.0)** binary with its real `auth` schema migrations, **PostgREST v12.2.3**, PostgreSQL 16, and a small HTTP proxy exposing `/auth/v1` and `/rest/v1`. Email autoconfirm was on. **Not included: Supabase Realtime and Supabase Storage services** (their Docker images couldn't be downloaded here).
3. **Headless Chromium (Playwright)** driving the real UI (`vite dev`) against environment 2.

A hosted Supabase project was **not** available. No Supabase credentials were provided.

## Results
| Suite | Command | Result |
|---|---|---|
| Type-check + production build | `npm run build` | ✅ passes |
| Unit tests (validation, formatting, error mapping) | `npm test` | ✅ 10/10 |
| DB RLS & flow tests, 3 simulated accounts (env 1) | `supabase/tests/run_local.sh` | ✅ 71/71 |
| Service-layer E2E, 3 real Auth accounts (env 2) | `tests/e2e/two-accounts.e2e.test.ts` | ✅ 20/20 |
| UI walkthrough (env 2 + Chromium) | ad-hoc Playwright script (not shipped) | ✅ all steps, see below |

### Feature checklist
| Feature | Status | Evidence |
|---|---|---|
| Registration | ✅ Tested | E2E (real GoTrue) + UI sign-up form |
| Duplicate username / email rejected | ✅ Tested | E2E |
| Login, wrong-password error | ✅ Tested | E2E + UI (mobile login) |
| Session restoration | ✅ Tested | UI: reload on `/home` stays signed in; E2E: fresh client with same storage restores session |
| Onboarding persistence | ✅ Tested | E2E per-step checks; UI: reload at step 3 resumes at step 3 |
| Returning user skips onboarding | ✅ Tested | UI: login after completion lands on `/home` |
| Profile editing | ✅ Tested | E2E + UI (edit modal saves bio) |
| Cannot edit another user's profile | ✅ Tested | E2E + SQL |
| User discovery + filters + pagination | ✅ Tested | E2E + SQL + UI Explore |
| Skill request creation | ✅ Tested | E2E + UI (Skill Exchange modal → "Request sent") |
| Accept / decline requests | ✅ Tested | E2E + SQL. Accept via UI was triggered through the API as the second user; the UI then showed the conversation |
| Authorized messaging only | ✅ Tested | E2E + SQL (outsider can't read/post; no client conversation creation; sender spoofing blocked) |
| Unread counts | ✅ Tested | E2E + UI (sidebar badge) |
| Privacy rules (discovery, location masking, request permissions, blocking) | ✅ Tested | E2E + SQL |
| Projects, communities, saved items, activity | ✅ Tested | E2E + SQL |
| Change password | ✅ Tested | E2E (wrong current rejected; new one works) |
| Logout | ✅ Tested | UI (dialog → landing; `/home` then redirects) + E2E |
| Account deletion | ✅ Tested | E2E (login afterwards fails; messages anonymised) + SQL |
| Data export | ✅ Tested | E2E |
| Responsive layout | ✅ Tested | UI at 390 px: no horizontal overflow on landing/home |
| **Realtime message delivery** | ⚠️ **Not tested** | Needs the Supabase Realtime service. Code uses `postgres_changes` on `messages`; the table is added to `supabase_realtime` in migration 0004 |
| **Avatar upload (Storage)** | ⚠️ **Not tested end-to-end** | Storage *policies* tested in SQL (can't write into another user's folder). The upload API was not run |
| **Email verification link flow** | ⚠️ **Not tested** | Needs SMTP. Tests ran with autoconfirm. The "check your email" screen and `/auth/callback` exist but weren't exercised with a real email |
| Hosted Supabase project | ⚠️ **Not tested** | Run the steps below on your project |

### Bugs found and fixed during testing
- The skill autocomplete dropdown stayed open after pressing Enter and covered the onboarding **Next** button. Fixed: it now closes after each add and on Escape.

## How to verify on your Supabase project (recommended before launch)
1. Apply the migrations and set the env vars (README).
2. In two browsers (or one normal + one private window), register two accounts and complete onboarding.
3. Account A → Explore → Skill Exchange with B. Account B → Messages → Requests → Accept.
4. Send messages both ways; they should appear **live** without refresh (this verifies Realtime).
5. Upload a profile picture on My Profile (this verifies Storage).
6. With "Confirm email" ON, register a third account and click the email link (this verifies the callback).
7. Optional: run the E2E suite against a disposable project with autoconfirm enabled.
