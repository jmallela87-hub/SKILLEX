import { Home, Search, MessageSquareMore, User, Settings, type LucideIcon } from 'lucide-react';

/** Exactly five dashboard destinations (per spec). */
export const NAV_ITEMS: { label: string; to: string; icon: LucideIcon; badge?: 'messages' }[] = [
  { label: 'Home', to: '/home', icon: Home },
  { label: 'Explore', to: '/explore', icon: Search },
  { label: 'Messages', to: '/messages', icon: MessageSquareMore, badge: 'messages' },
  { label: 'My Profile', to: '/profile', icon: User },
  { label: 'Settings', to: '/settings', icon: Settings },
];
