import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { getMyProfile } from '@/services/profiles';
import { toMessage } from '@/lib/errors';
import type { FullProfile } from '@/types';

interface AuthState {
  configured: boolean;
  loading: boolean;          // initial session restoration
  session: Session | null;
  user: User | null;
  profile: FullProfile | null;
  profileError: string | null;
  refreshProfile: () => Promise<FullProfile | null>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<FullProfile | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [loading, setLoading] = useState(isSupabaseConfigured);
  const profileRequest = useRef(0);

  const loadProfile = useCallback(async (uid: string | undefined) => {
    const requestId = ++profileRequest.current;

    if (!uid) {
      setProfile(null);
      setProfileError(null);
      return null;
    }

    setProfile((current) => current?.id === uid ? current : null);

    try {
      const p = await getMyProfile(uid);

      if (requestId !== profileRequest.current) return null;

      if (p && p.id !== uid) {
        setProfile(null);
        setProfileError('Profile identity mismatch. Please sign in again.');
        return null;
      }

      setProfile(p);
      setProfileError(null);
      return p;
    } catch (e) {
      if (requestId === profileRequest.current) {
        setProfileError(toMessage(e));
      }
      return null;
    }
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let active = true;
    // Restore persisted session on load
    supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return;
      setSession(data.session);
      await loadProfile(data.session?.user.id);
      if (active) setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s);
      if (event === 'SIGNED_OUT') { setProfile(null); return; }
      if (event === 'SIGNED_IN' || event === 'USER_UPDATED') {
        // defer to avoid calling Supabase inside the auth callback lock
        setTimeout(() => { void loadProfile(s?.user.id); }, 0);
      }
    });
    return () => { active = false; sub.subscription.unsubscribe(); };
  }, [loadProfile]);

  const refreshProfile = useCallback(() => loadProfile(session?.user.id), [loadProfile, session?.user.id]);

  const value = useMemo<AuthState>(() => ({
    configured: isSupabaseConfigured, loading, session, user: session?.user ?? null,
    profile, profileError, refreshProfile,
  }), [loading, session, profile, profileError, refreshProfile]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

/** For pages behind RequireOnboarded: user and profile are guaranteed. */
export function useMe() {
  const { user, profile, refreshProfile } = useAuth();
  if (!user || !profile) throw new Error('useMe used outside an authenticated route');
  return { user, profile, refreshProfile };
}
