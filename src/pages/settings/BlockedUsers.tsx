import { Ban } from 'lucide-react';
import { useMe } from '@/hooks/useAuth';
import { useAsync } from '@/hooks/useAsync';
import { useToast } from '@/components/ui/Toast';
import { Avatar, Card, EmptyState, ErrorBox, Spinner } from '@/components/ui/Misc';
import { Button } from '@/components/ui/Button';
import { getBlockedUsers, unblockUser } from '@/services/social';
import { toMessage } from '@/lib/errors';
import { timeAgo } from '@/lib/format';
import { SettingsHeader } from './SettingsUI';

export default function BlockedUsers() {
  const { user } = useMe();
  const toast = useToast();
  const list = useAsync(getBlockedUsers, []);
  return (
    <div className="max-w-3xl">
      <SettingsHeader title="Blocked Users" subtitle="People you've blocked can't find you, request or message you." back="/settings/privacy" />
      {list.loading ? <div className="flex justify-center py-10"><Spinner /></div>
        : list.error ? <ErrorBox message={list.error} onRetry={list.reload} />
        : !list.data?.length ? <EmptyState icon={Ban} title="No blocked users" text="You can block someone from their profile, search result or conversation." />
        : <Card className="divide-y divide-line">{list.data.map((b) => (
            <div key={b.user_id} className="flex items-center gap-4 px-5 py-4">
              <Avatar name={b.full_name || b.username} path={b.avatar_path} size={44} />
              <div className="min-w-0 flex-1"><p className="font-semibold">{b.full_name || b.username}</p><p className="text-sm text-mute">@{b.username} · blocked {timeAgo(b.blocked_at)}</p></div>
              <Button size="sm" variant="secondary" onClick={async () => { try { await unblockUser(user.id, b.user_id); toast('Unblocked'); list.reload(); } catch (e) { toast(toMessage(e), 'error'); } }}>Unblock</Button>
            </div>))}
          </Card>}
    </div>
  );
}
