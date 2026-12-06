import { Link, NavLink } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { Logo } from '@/components/ui/Logo';
import { Avatar, Badge } from '@/components/ui/Misc';
import { useBadges } from '@/hooks/useBadges';
import { useMe } from '@/hooks/useAuth';
import { NAV_ITEMS } from './nav';

export function Sidebar() {
  const { unreadMessages, pendingRequests } = useBadges();
  const { profile } = useMe();
  const msgBadge = unreadMessages + pendingRequests;
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-[260px] flex-col bg-white shadow-[1px_0_10px_rgba(0,0,0,0.025)] lg:flex">
      <div className="flex h-[88px] items-center px-7"><Logo to="/home" size="md" /></div>
      <nav className="flex-1 space-y-1.5 px-4 pt-6" aria-label="Dashboard">
        {NAV_ITEMS.map((n) => (
          <NavLink key={n.to} to={n.to}
            className={({ isActive }) => `flex h-14 items-center gap-4 rounded-2xl px-5 text-[17px] font-medium transition-colors ${isActive ? 'bg-ink text-white' : 'text-ink hover:bg-soft'}`}>
            {({ isActive }) => (<>
              <n.icon className="h-6 w-6" strokeWidth={1.7} />
              <span className="flex-1">{n.label}</span>
              {n.badge && msgBadge > 0 && <span className={isActive ? '[&>span]:bg-white [&>span]:text-ink' : ''}><Badge count={msgBadge} /></span>}
            </>)}
          </NavLink>
        ))}
      </nav>
      <Link to="/profile" className="mx-4 mb-5 flex items-center gap-3 px-2 pt-5">
        <Avatar name={profile.full_name || profile.username} path={profile.avatar_path} size={44} dark />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{profile.full_name || profile.username}</p>
          <p className="truncate text-sm text-mute">@{profile.username}</p>
        </div>
        <ChevronRight className="h-5 w-5" />
      </Link>
    </aside>
  );
}

export function MobileNav() {
  const { unreadMessages, pendingRequests } = useBadges();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 grid min-h-[68px] grid-cols-5 border-t border-line bg-white pb-[calc(0.5rem+env(safe-area-inset-bottom))] lg:hidden" aria-label="Dashboard mobile">
      {NAV_ITEMS.map((n) => (
        <NavLink key={n.to} to={n.to} className={({ isActive }) => `relative flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium ${isActive ? 'text-ink' : 'text-neutral-500'}`}>
          {({ isActive }) => (<>
            <span className={`flex h-8 w-12 items-center justify-center rounded-full ${isActive ? 'bg-ink text-white' : ''}`}><n.icon className="h-5 w-5" /></span>
            {n.label}
            {n.badge && unreadMessages + pendingRequests > 0 && <span className="absolute right-[18%] top-1.5"><Badge count={unreadMessages + pendingRequests} /></span>}
          </>)}
        </NavLink>
      ))}
    </nav>
  );
}
