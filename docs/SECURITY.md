# Security model

- **Credentials**: handled entirely by Supabase Auth (bcrypt). The app never stores passwords. supabase-js persists only its session token. No API keys or passwords are written to localStorage by app code.
- **Keys**: only `VITE_SUPABASE_URL` and the public anon key are used in the frontend. The `service_role` key is never referenced.
- **RLS on every table** (`20261128000003_rls.sql`). API roles start with all privileges revoked, then get precise grants:
  - `profiles`: select/update own row only. Column-level UPDATE grant, so `id` and `created_at` can't be changed.
  - Messages: readable and insertable only by conversation members. `sender_id` must equal `auth.uid()`. Blocked pairs can't post (`can_message`).
  - Conversations and memberships: no client INSERT. They are created only by `respond_skill_request` / `create_project` / `respond_project_join`.
  - Requests: no client INSERT. `send_skill_request` checks blocks, discovery and the receiver's `request_permission`, and that offered/requested skills really exist on the profiles.
  - Projects and communities: only owners update or delete. Members join themselves only, and can't self-assign owner.
  - Notifications and activity: owner read-only; written by server functions.
  - Reports: insert as yourself; read only your own.
- **Storage**: `avatars` bucket, 2 MB, image MIME types only. Writes are allowed only under `<auth.uid()>/…`.
- **Location privacy**: only city/region/country text is stored, and the client rejects street-address-like input. `location_visibility` masks output, and the location filter matches only what the owner made visible.
- **Account deletion**: `delete_my_account()` deletes the auth user, which cascades to all owned rows. Avatar files are removed first.
- **Input validation**: client-side (`src/lib/validation.ts`) plus database CHECK constraints for every length and enum.
- **Recovery codes**: five random 128-bit one-time codes are returned only at initial issuance or explicit regeneration. Only peppered HMAC-SHA-256 hashes are stored in a non-exposed schema. A security-definer RPC consumes one code atomically; the other codes remain active without expiry. Email and IP buckets are rate-limited to five attempts per 15 minutes. The public recovery response is identical for valid and invalid account details.

### Recovery-code setup (manual deployment)

1. In Supabase Dashboard → Edge Functions → Secrets, configure `RECOVERY_CODE_PEPPER` (a random value with at least 32 characters). Supabase provides `SUPABASE_SERVICE_ROLE_KEY` to Edge Functions; keep both server-side and never add them to `.env.local` or a `VITE_` variable.
2. Apply `supabase/migrations/20261129000002_recovery_codes.sql` after the existing migrations, first to a local disposable Supabase project and then to production only through the normal reviewed migration process.
3. Deploy `supabase/functions/recovery-codes` with JWT verification disabled at the gateway as configured in `supabase/config.jsonc`. The function validates bearer tokens itself for issue/regenerate, and requires a fresh password-authenticated token for regeneration.
4. In Auth URL Configuration, ensure the email confirmation redirect includes `/auth/callback`.
5. Verify signup after email confirmation, one-time display, code consumption, failed-attempt throttling, and regeneration on a disposable project. Never test recovery against production accounts.
