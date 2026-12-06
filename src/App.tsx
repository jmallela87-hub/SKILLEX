import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { RequireAuth, RequireOnboarded, OnboardingOnly } from '@/components/layout/Guards';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { PageLoader } from '@/components/ui/Misc';
import Landing from '@/pages/Landing';
import AuthCallback from '@/pages/AuthCallback';
import NotFound from '@/pages/NotFound';

const InfoPage = lazy(() => import('@/pages/InfoPage'));
const Onboarding = lazy(() => import('@/pages/onboarding/Onboarding'));
const OnboardingComplete = lazy(() => import('@/pages/onboarding/OnboardingComplete'));
const Home = lazy(() => import('@/pages/Home'));
const Explore = lazy(() => import('@/pages/Explore'));
const Messages = lazy(() => import('@/pages/Messages'));
const MyProfile = lazy(() => import('@/pages/MyProfile'));
const PublicProfile = lazy(() => import('@/pages/PublicProfile'));
const Settings = lazy(() => import('@/pages/settings/Settings'));
const AccountSettings = lazy(() => import('@/pages/settings/AccountSettings'));
const PrivacySettings = lazy(() => import('@/pages/settings/PrivacySettings'));
const LocationPrivacy = lazy(() => import('@/pages/settings/LocationPrivacy'));
const BlockedUsers = lazy(() => import('@/pages/settings/BlockedUsers'));
const DataPrivacy = lazy(() => import('@/pages/settings/DataPrivacy'));
const AboutSettings = lazy(() => import('@/pages/settings/AboutSettings'));
const AboutDetail = lazy(() => import('@/pages/settings/AboutDetail'));

export default function App() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/auth/callback" element={<AuthCallback />} />
        <Route path="/info/:slug" element={<InfoPage />} />

        <Route element={<RequireAuth />}>
          <Route element={<OnboardingOnly />}>
            <Route path="/onboarding" element={<Onboarding />} />
          </Route>
          <Route path="/onboarding/complete" element={<OnboardingComplete />} />

          <Route element={<RequireOnboarded />}>
            <Route element={<DashboardLayout />}>
              <Route path="/home" element={<Home />} />
              <Route path="/explore" element={<Explore />} />
              <Route path="/messages" element={<Messages />} />
              <Route path="/profile" element={<MyProfile />} />
              <Route path="/u/:username" element={<PublicProfile />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="/settings/account" element={<AccountSettings />} />
              <Route path="/settings/privacy" element={<PrivacySettings />} />
              <Route path="/settings/privacy/location" element={<LocationPrivacy />} />
              <Route path="/settings/privacy/blocked" element={<BlockedUsers />} />
              <Route path="/settings/privacy/data" element={<DataPrivacy />} />
              <Route path="/settings/about" element={<AboutSettings />} />
              <Route path="/settings/about/:slug" element={<AboutDetail />} />
            </Route>
          </Route>
        </Route>

        <Route path="/dashboard" element={<Navigate to="/home" replace />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
}
