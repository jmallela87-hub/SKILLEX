import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeftRight, Bell, Check, Users, X } from 'lucide-react';
import { useBadges } from '@/hooks/useBadges';
import { useMe } from '@/hooks/useAuth';
import { getProfileCards } from '@/services/profiles';
import { markAllNotificationsRead } from '@/services/social';
import { timeAgo } from '@/lib/format';
import { Spinner } from '@/components/ui/Misc';
import type { NotificationRow, ProfileCard } from '@/types';

const TEXT: Record<NotificationRow['type'], (n: string) => string> = {
  skill_request: (n) => `${n} sent you a request`,
  request_accepted: (n) => `${n} accepted your request`,
  request_declined: (n) => `${n} declined your request`,
  project_join_request: (n) => `${n} wants to join your project`,
  project_join_accepted: (n) => `${n} accepted you into their project`,
  project_join_declined: (n) => `${n} declined your project request`,
};

export function NotificationsPanel({ onClose }: { onClose: () => void }) {
  const { notifications, refresh } = useBadges();
  const { user } = useMe();
  const navigate = useNavigate();
  const [cards, setCards] = useState<Record<string, ProfileCard>>({});
  const [loading, setLoading] = useState(true);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    getProfileCards(notifications.map((n) => n.actor_id ?? '')).then(setCards).finally(() => setLoading(false));
    if (notifications.some((n) => !n.read_at)) void markAllNotificationsRead(user.id).then(refresh);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (!ref.current?.parentElement?.contains(e.target as Node)) onClose(); };
    document.addEventListener('mousedown', close); return () => document.removeEventListener('mousedown', close);
  }, [onClose]);

  const go = (n: NotificationRow) => {
    onClose();
    if (n.type === 'skill_request' || n.type === 'project_join_request') navigate('/messages?tab=requests');
    else if (n.type.startsWith('project')) navigate('/messages?tab=projects');
    else navigate('/messages');
  };

  return (
    <div ref={ref} className="fixed inset-x-3 top-[76px] z-40 max-h-[70vh] overflow-y-auto rounded-2xl border border-line bg-white shadow-pop sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-[380px]">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <p className="font-bold">Notifications</p>
        <button onClick={onClose} aria-label="Close notifications" className="rounded p-1 hover:bg-soft"><X className="h-4 w-4" /></button>
      </div>
      {loading ? <div className="flex justify-center py-8"><Spinner /></div>
        : notifications.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-mute"><Bell className="mx-auto mb-2 h-6 w-6" />No notifications yet.</div>
        ) : notifications.map((n) => {
          const name = (n.actor_id && (cards[n.actor_id]?.full_name || cards[n.actor_id]?.username)) || 'A member';
          const Icon = n.type.startsWith('project') ? Users : n.type === 'request_accepted' ? Check : ArrowLeftRight;
          return (
            <button key={n.id} onClick={() => go(n)} className={`flex w-full items-start gap-3 border-b border-line px-4 py-3 text-left last:border-0 hover:bg-soft ${!n.read_at ? 'bg-neutral-50' : ''}`}>
              <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line"><Icon className="h-4 w-4" /></span>
              <span className="flex-1 text-sm"><span className="font-medium">{TEXT[n.type](name)}</span><span className="mt-0.5 block text-xs text-mute">{timeAgo(n.created_at)}</span></span>
              {!n.read_at && <span className="mt-2 h-2 w-2 rounded-full bg-ink" />}
            </button>
          );
        })}
    </div>
  );
}
