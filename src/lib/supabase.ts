import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

// Public configuration used by authenticated resumable Storage uploads.
export const supabaseUrl = url ?? '';
export const supabaseAnonKey = anonKey ?? '';


/** True only when both public env vars are present and look valid. */
export const isSupabaseConfigured =
  !!url && !!anonKey && /^https?:\/\//.test(url) && !url.includes('your-project-ref');

/**
 * Single shared client. When env vars are missing we still create a client
 * against an unroutable URL so imports never crash, but every UI entry point
 * checks `isSupabaseConfigured` first and shows a configuration message
 * instead of pretending to work.
 */
export const supabase: SupabaseClient = createClient(
  isSupabaseConfigured ? url! : 'http://supabase-not-configured.invalid',
  isSupabaseConfigured ? anonKey! : 'not-configured',
  {
    auth: {
      persistSession: true, // Supabase stores only its session token; never passwords
      autoRefreshToken: true,
      detectSessionInUrl: true,
      flowType: 'pkce',
    },
    realtime: { params: { eventsPerSecond: 10 } },
  },
);

export const NOT_CONFIGURED_MESSAGE =
  'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env.local and restart the dev server.';
