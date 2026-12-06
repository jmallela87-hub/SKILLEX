import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Bell, ChevronDown, LogOut, Search, Settings, User } from 'lucide-react';
import { Avatar } from '@/components/ui/Misc';
import { LogoMark } from '@/components/ui/Logo';
import { ConfirmDialog } from '@/components/ui/Modal';
import { useMe } from '@/hooks/useAuth';
import { useBadges } from '@/hooks/useBadges';
import { NotificationsPanel } from './NotificationsPanel';
import { useLogout } from '@/hooks/useLogout';

export function TopBar() {
  const { profile } = useMe();
  const { unreadNotifications } = useBadges();
  const navigate = useNavigate();
  const loc = useLocation();
  const [params] = useSearchParams();
  const [q, setQ] = useState('');
  const [menu, setMenu] = useState(false);
  const [notif, setNotif] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const logout = useLogout();

  useEffect(() => { if (loc.pathname === '/explore') setQ(params.get('q') ?? ''); }, [loc.pathname, params]);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (!menuRef.current?.contains(e.target as Node)) setMenu(false); };
    document.addEventListener('mousedown', close); return () => document.removeEventListener('mousedown', close);
  }, []);
  useEffect(() => { setMenu(false); setNotif(false); }, [loc.pathname]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const tab = params.get('tab');
    navigate(`/explore?${new URLSearchParams({ ...(tab && loc.pathname === '/explore' ? { tab } : {}), q: q.trim() })}`);
  };

  return (
    <header className="sticky top-0 z-20 flex h-16 min-w-0 items-center gap-1.5 bg-white/95 px-3 backdrop-blur sm:h-[72px] sm:gap-3 sm:px-6 lg:h-[88px] lg:px-8">
      <Link to="/home" className="lg:hidden" aria-label="SKILLEX home"><LogoMark className="h-6 w-6 sm:h-7 sm:w-7" /></Link>
      {loc.pathname === '/explore' && (
        <form onSubmit={submit} role="search" className="relative min-w-0 max-w-[860px] flex-1">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2" />
          <input value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search skills, people, projects"
            placeholder="Search skills, people, projects..." maxLength={100}
            className="h-10 w-full rounded-xl border border-neutral-300 bg-white pl-10 pr-2 text-sm sm:h-12 sm:rounded-2xl sm:pl-12 sm:pr-4 sm:text-[15px] placeholder:text-neutral-600 focus:border-ink focus:outline-none focus:ring-1 focus:ring-ink" />
        </form>
      )}
      <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-4">
        <div className="relative">
          <button onClick={() => setNotif((v) => !v)} aria-label={`Notifications${unreadNotifications ? `, ${unreadNotifications} unread` : ''}`} aria-expanded={notif}
            className="relative rounded-xl p-2 hover:bg-soft">
            <Bell className="h-6 w-6" strokeWidth={1.7} />
            {unreadNotifications > 0 && <span className="absolute right-2 top-1.5 h-2.5 w-2.5 rounded-full bg-ink ring-2 ring-white" />}
          </button>
          {notif && <NotificationsPanel onClose={() => setNotif(false)} />}
        </div>
        <div className="relative" ref={menuRef}>
          <button onClick={() => setMenu((m) => !m)} aria-haspopup="menu" aria-expanded={menu} aria-label="Profile menu" className="flex items-center gap-2">
            <Avatar name={profile.full_name || profile.username} path={profile.avatar_path} size={40} dark />
            <ChevronDown className="hidden h-5 w-5 sm:block" />
          </button>
          {menu && (
            <div role="menu" className="absolute right-0 z-30 mt-2 w-56 overflow-hidden rounded-xl border border-line bg-white py-1 shadow-pop">
              <div className="border-b border-line px-4 py-3"><p className="truncate font-semibold">{profile.full_name}</p><p className="truncate text-sm text-mute">@{profile.username}</p></div>
              <Link role="menuitem" to="/profile" className="flex items-center gap-2.5 px-4 py-2.5 text-sm font-medium hover:bg-soft"><User className="h-4 w-4" />My Profile</Link>
              <Link role="menuitem" to="/settings" className="flex items-center gap-2.5 px-4 py-2.5 text-sm font-medium hover:bg-soft"><Settings className="h-4 w-4" />Settings</Link>
              <button role="menuitem" onClick={() => { setMenu(false); logout.ask(); }} className="flex w-full items-center gap-2.5 px-4 py-2.5 text-sm font-medium text-red-600 hover:bg-soft"><LogOut className="h-4 w-4" />Log Out</button>
            </div>
          )}
        </div>
      </div>
      <ConfirmDialog {...logout.dialogProps} />
    </header>
  );
}
