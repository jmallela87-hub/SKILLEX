import { Outlet } from 'react-router-dom';
import { BadgeProvider } from '@/hooks/useBadges';
import { Sidebar, MobileNav } from './Sidebar';
import { TopBar } from './TopBar';
import { VoiceCallManager } from './VoiceCallManager';
import { VideoCallManager } from './VideoCallManager';

export function DashboardLayout() {
  return (
    <BadgeProvider>
      <VoiceCallManager />
      <VideoCallManager />
      <div className="min-h-dvh min-w-0 overflow-x-clip bg-white">
        <Sidebar />
        <div className="lg:pl-[260px]">
          <TopBar />
          <main className="mx-auto min-w-0 w-full max-w-[1480px] px-3 pb-[calc(5.5rem+env(safe-area-inset-bottom))] pt-4 sm:px-6 sm:pt-6 lg:px-8 lg:pb-10">
            <Outlet />
          </main>
        </div>
        <MobileNav />
      </div>
    </BadgeProvider>
  );
}
