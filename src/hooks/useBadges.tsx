import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useAuth } from './useAuth';
import { getUnreadCount, subscribeToMessages } from '@/services/messages';
import { getMyRequests } from '@/services/requests';
import { getNotifications, subscribeToNotifications } from '@/services/social';
import { supabase } from '@/lib/supabase';
import type { NotificationRow } from '@/types';

interface Badges {
  unreadMessages: number; pendingRequests: number; notifications: NotificationRow[];
  unreadNotifications: number; refresh: () => Promise<void>;
}
const Ctx = createContext<Badges | null>(null);

export function BadgeProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [unreadMessages, setUnread] = useState(0);
  const [pendingRequests, setPending] = useState(0);
  const [notifications, setNotifications] = useState<NotificationRow[]>([]);

  const refresh = useCallback(async () => {
    if (!user) return;
    try {
      const [u, r, n] = await Promise.all([getUnreadCount(), getMyRequests(), getNotifications(user.id)]);
      setUnread(u);
      setPending(r.filter((x) => x.direction === 'incoming' && x.status === 'pending').length);
      setNotifications(n);
    } catch { /* badges are non-critical; pages show their own errors */ }
  }, [user]);

  useEffect(() => {
    if (!user) return;
    void refresh();
    const ch1 = subscribeToMessages(() => void refresh());
    const ch2 = subscribeToNotifications(user.id, () => void refresh());
    const onFocus = () => void refresh();
    window.addEventListener('focus', onFocus);
    return () => { void supabase.removeChannel(ch1); void supabase.removeChannel(ch2); window.removeEventListener('focus', onFocus); };
  }, [user, refresh]);

  const value = useMemo(() => ({
    unreadMessages, pendingRequests, notifications,
    unreadNotifications: notifications.filter((n) => !n.read_at).length, refresh,
  }), [unreadMessages, pendingRequests, notifications, refresh]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useBadges() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useBadges must be used inside BadgeProvider');
  return c;
}
