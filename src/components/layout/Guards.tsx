import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { PageLoader, ErrorBox } from '@/components/ui/Misc';
import { ConfigNotice } from './ConfigNotice';

export function RequireAuth() {
  const { configured, loading, user, profile, profileError, refreshProfile } = useAuth();
  const loc = useLocation();
  if (!configured) return <ConfigNotice />;
  if (loading) return <PageLoader label="Restoring your session…" />;
  if (!user) return <Navigate to="/" replace state={{ auth: 'login', from: loc.pathname }} />;
  if (!profile) {
    if (profileError) return <div className="mx-auto max-w-md p-6"><ErrorBox message={profileError} onRetry={() => void refreshProfile()} /></div>;
    return <PageLoader label="Loading your profile…" />;
  }
  return <Outlet />;
}

export function RequireOnboarded() {
  const { profile } = useAuth();
  if (profile && !profile.onboarding_completed) return <Navigate to="/onboarding" replace />;
  return <Outlet />;
}

export function OnboardingOnly() {
  const { profile } = useAuth();
  if (profile?.onboarding_completed) return <Navigate to="/home" replace />;
  return <Outlet />;
}
