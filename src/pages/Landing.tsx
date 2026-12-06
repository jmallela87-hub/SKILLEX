import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { LandingNav, Hero, CoreValues, HowItWorks, WhatYouCanDo, WhySkillex, CTA, Footer } from '@/components/landing/Sections';
import { AuthModal, type AuthMode } from '@/components/auth/AuthModal';
import { useAuth } from '@/hooks/useAuth';

export default function Landing() {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const loc = useLocation();
  const [auth, setAuth] = useState<{ open: boolean; mode: AuthMode }>({ open: false, mode: 'signup' });

  useEffect(() => {
    const st = loc.state as { auth?: AuthMode } | null;
    if (st?.auth && !user) setAuth({ open: true, mode: st.auth });
  }, [loc.state, user]);

  const dashboard = () => navigate(profile && !profile.onboarding_completed ? '/onboarding' : '/home');
  const getStarted = () => (user ? dashboard() : setAuth({ open: true, mode: 'signup' }));
  const signIn = () => setAuth({ open: true, mode: 'login' });
  const explore = () => (user ? navigate('/explore?tab=skills') : setAuth({ open: true, mode: 'signup' }));

  return (
    <div className="min-h-screen bg-white">
      <LandingNav onSignIn={signIn} onGetStarted={getStarted} authed={!!user} />
      <main>
        <Hero onGetStarted={getStarted} onExplore={explore} />
        <CoreValues />
        <HowItWorks />
        <WhatYouCanDo />
        <WhySkillex />
        <CTA onGetStarted={getStarted} />
      </main>
      <Footer />
      <AuthModal open={auth.open} mode={auth.mode} onMode={(m) => setAuth({ open: true, mode: m })} onClose={() => setAuth((a) => ({ ...a, open: false }))} />
    </div>
  );
}
