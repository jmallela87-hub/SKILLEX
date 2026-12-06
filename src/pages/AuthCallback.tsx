import { useEffect, useState } from 'react';
import { Navigate, Link } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { PageLoader } from '@/components/ui/Misc';
import { ConfigNotice } from '@/components/layout/ConfigNotice';
import { issueRecoveryCodes } from '@/services/auth';
import { Button } from '@/components/ui/Button';

/** Landing target for the email-verification link. supabase-js exchanges the code automatically. */
export default function AuthCallback() {
  const { configured, loading, user, profile } = useAuth();
  const [timedOut, setTimedOut] = useState(false);
  const [codes, setCodes] = useState<string[] | null>(null);
  const [issueFinished, setIssueFinished] = useState(false);
  useEffect(() => {
    if (!user || issueFinished) return;
    let cancelled = false;
    issueRecoveryCodes().then((result) => { if (!cancelled) { setCodes(result.length ? result : null); setIssueFinished(true); } })
      .catch(() => { if (!cancelled) setIssueFinished(true); });
    return () => { cancelled = true; };
  }, [user, issueFinished]);
  const urlError = new URLSearchParams(window.location.search).get('error_description')
    ?? new URLSearchParams(window.location.hash.slice(1)).get('error_description');
  useEffect(() => { const t = setTimeout(() => setTimedOut(true), 8000); return () => clearTimeout(t); }, []);
  if (!configured) return <ConfigNotice />;
  if (urlError || (timedOut && !user)) {
    return (
      <div className="mx-auto max-w-md px-4 py-24 text-center">
        <h1 className="text-2xl font-bold">Verification link problem</h1>
        <p className="mt-2 text-mute">{urlError ?? 'The link may have expired or was already used.'} Try logging in, or request a new email.</p>
        <Link to="/" state={{ auth: 'login' }} className="mt-6 inline-flex h-11 items-center rounded-xl bg-ink px-5 font-semibold text-white">Go to login</Link>
      </div>
    );
  }
  if (loading || !user || !profile || !issueFinished) return <PageLoader label="Verifying your email…" />;
  if (codes) return <div className="mx-auto max-w-lg px-4 py-20 text-center"><h1 className="text-3xl font-extrabold">Save your recovery codes</h1><p className="mt-3 text-neutral-700">These codes are shown once. Store them securely. Each works one time and never expires.</p><ol className="my-6 grid gap-2 rounded-xl bg-soft p-5 font-mono sm:grid-cols-2">{codes.map((code) => <li key={code}>{code}</li>)}</ol><Button onClick={() => setCodes(null)}>I've saved these codes</Button>{!codes && <Navigate to={profile.onboarding_completed ? '/home' : '/onboarding'} replace />}</div>;
  return <Navigate to={profile.onboarding_completed ? '/home' : '/onboarding'} replace />;
}
