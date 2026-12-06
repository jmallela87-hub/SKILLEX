import { Link, Navigate } from 'react-router-dom';
import { ArrowRight, Check } from 'lucide-react';
import { useMe } from '@/hooks/useAuth';
import { Logo } from '@/components/ui/Logo';

export default function OnboardingComplete() {
  const { profile } = useMe();
  if (!profile.onboarding_completed) return <Navigate to="/onboarding" replace />;
  const items = ['Profile Details', 'Education / Work', 'Skills', 'Learning Goals', 'Preferences'];
  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-4 py-10 text-center">
      <Logo />
      <span className="mt-10 inline-flex h-24 w-24 items-center justify-center rounded-full border-[3px] border-ink"><Check className="h-12 w-12" strokeWidth={2.5} /></span>
      <h1 className="mt-6 text-4xl font-extrabold tracking-tight">Profile Completed!</h1>
      <p className="mt-3 text-neutral-700">Your SKILLEX profile is ready. You can now learn, share, collaborate and grow with the community.</p>
      <Link to="/home" replace className="mt-8 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-ink font-semibold text-white hover:bg-neutral-800">Go to Dashboard <ArrowRight className="h-4 w-4" /></Link>
      <ul className="mt-8 w-full divide-y divide-line rounded-2xl border border-line text-left">
        {items.map((i) => <li key={i} className="flex items-center justify-between px-4 py-3 font-medium">{i}<Check className="h-5 w-5" /></li>)}
      </ul>
    </div>
  );
}
