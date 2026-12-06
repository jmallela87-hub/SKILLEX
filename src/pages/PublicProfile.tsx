import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeftRight, Ban, Clock, Flag, Globe, GraduationCap, Layers,
  MapPin, MessageSquare, MoreHorizontal, Pencil, Share2,
  Target, UserPlus, UserX, User, BookOpen,
  Info, FileText, Sparkles,
} from 'lucide-react';
import { useMe } from '@/hooks/useAuth';
import { useAsync } from '@/hooks/useAsync';
import { useToast } from '@/components/ui/Toast';
import { Avatar, Card, Chip, EmptyState, ErrorBox, PageLoader } from '@/components/ui/Misc';
import { Button } from '@/components/ui/Button';
import { Menu } from '@/components/ui/Menu';
import { ConfirmDialog } from '@/components/ui/Modal';
import { RequestModal, type RequestTarget } from '@/components/modals/RequestModal';
import { ReportModal } from '@/components/modals/ReportModal';
import { getPublicProfile } from '@/services/profiles';
import { blockUser, unblockUser } from '@/services/social';
import { capitalize, longDate } from '@/lib/format';
import { toMessage } from '@/lib/errors';
import { shareProfile } from './MyProfile';
import { ProfileRatings } from '@/components/profile/ProfileRatings';
import { VerifiedSkills } from '@/components/profile/VerifiedSkills';
import { ProfilePortfolio } from '@/components/profile/ProfilePortfolio';

type Tab = 'overview' | 'skills' | 'learning' | 'highlights';

const TABS: { key: Tab; label: string; icon: typeof User }[] = [
  { key: 'overview', label: 'Overview', icon: User },
  { key: 'skills', label: 'Skills', icon: Layers },
  { key: 'learning', label: 'Learning', icon: BookOpen },
  { key: 'highlights', label: 'Highlights', icon: Sparkles },
];

export default function PublicProfile() {
  const { username = '' } = useParams();
  const { user, profile: me } = useMe();
  const navigate = useNavigate();
  const toast = useToast();
  const p = useAsync(() => getPublicProfile(username), [username]);
  const [req, setReq] = useState<RequestTarget | null>(null);
  const [report, setReport] = useState(false);
  const [blockOpen, setBlockOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<Tab>('overview');

  if (p.loading) return <PageLoader />;
  if (p.error) return <ErrorBox message={p.error} onRetry={p.reload} />;

  const d = p.data;
  if (!d) return <EmptyState icon={UserX} title="Profile not available" text="This person doesn't exist, has turned off profile discovery, or isn't visible to you." action={<Link to="/explore" className="font-semibold underline">Back to Explore</Link>} />;

  const isMe = d.id === user.id;
  const name = d.full_name || d.username;
  const exchange = d.skills_known.some((s) => me.learning.some((l) => l.name.toLowerCase() === s.toLowerCase()));

  return (
    <div className="mx-auto w-full max-w-5xl min-w-0">
      {isMe && (
        <div className="mb-4 rounded-xl border border-line bg-soft px-4 py-3 text-sm">
          This is how other members see your profile. <Link to="/profile" className="font-semibold underline">Back to My Profile</Link>
        </div>
      )}

      <Card className="overflow-hidden border-[#292929] !bg-[#080808] text-white">
        <div
          className="relative overflow-hidden px-5 pb-7 pt-6 sm:px-8 sm:pb-8 sm:pt-8"
          style={{
            background: 'radial-gradient(ellipse at 75% 5%, rgba(130,130,130,0.28), transparent 48%), radial-gradient(ellipse at 15% 100%, rgba(65,65,65,0.2), transparent 45%), linear-gradient(125deg, #050505 0%, #191919 52%, #080808 100%)',
          }}
        >
          <svg viewBox="0 0 800 300" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full opacity-30" aria-hidden="true">
            <g fill="none" stroke="#aaa" strokeOpacity=".35" strokeWidth="1">
              {Array.from({ length: 8 }).map((_, i) => (
                <path key={i} d={`M0 ${230 - i * 12} C 200 ${100 + i * 8}, 500 ${330 - i * 10}, 800 ${45 + i * 15}`} />
              ))}
            </g>
          </svg>

          <div className="relative z-10">
            <div className="mb-7">
              <span className="text-xs font-bold tracking-[0.3em] text-neutral-400">SKILLEX / PROFILE</span>
            </div>

            <div className="flex min-w-0 flex-col gap-5 sm:flex-row sm:items-center sm:gap-6">
              <div className="shrink-0 self-start rounded-full border-[4px] border-white/80 shadow-[0_0_30px_rgba(255,255,255,0.12)]">
                <Avatar name={name} path={d.avatar_path} size={150} dark />
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex min-w-0 flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0">
                    <h1 className="break-words text-3xl font-black tracking-tight text-white sm:text-5xl">{name}</h1>
                    <p className="mt-1 text-lg font-medium text-neutral-400">@{d.username}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {isMe ? (
                      <Button variant="secondary" icon={<Pencil className="h-4 w-4" />} onClick={() => navigate('/profile')}>Edit Profile</Button>
                    ) : d.is_blocked_by_me ? (
                      <Button variant="secondary" loading={busy} onClick={async () => {
                        setBusy(true);
                        try { await unblockUser(user.id, d.id); toast('Unblocked'); p.reload(); }
                        catch (e) { toast(toMessage(e), 'error'); }
                        finally { setBusy(false); }
                      }}>Unblock</Button>
                    ) : d.request_state === 'connected' ? (
                      <Button icon={<MessageSquare className="h-4 w-4" />} onClick={() => navigate(`/messages?with=${d.id}`)}>Message</Button>
                    ) : d.request_state === 'pending_out' ? (
                      <Button variant="secondary" disabled icon={<Clock className="h-4 w-4" />}>Request sent</Button>
                    ) : d.request_state === 'pending_in' ? (
                      <Button onClick={() => navigate('/messages?tab=requests')}>Respond to request</Button>
                    ) : !d.can_request ? (
                      <Button variant="secondary" disabled>Not accepting requests</Button>
                    ) : (
                      <>
                        {d.skills_known.length > 0 && (
                          <Button variant={exchange ? 'primary' : 'secondary'} icon={<ArrowLeftRight className="h-4 w-4" />} onClick={() => setReq({ id: d.id, name, kind: 'exchange' })}>Skill Exchange</Button>
                        )}
                        <Button variant={exchange || !d.skills_known.length ? 'secondary' : 'primary'} icon={<UserPlus className="h-4 w-4" />} onClick={() => setReq({ id: d.id, name, kind: 'connect' })}>Connect</Button>
                      </>
                    )}

                    <Menu label="More actions" trigger={<MoreHorizontal className="h-5 w-5" />} items={[
                      { label: 'Share profile', icon: <Share2 className="h-4 w-4" />, onClick: () => shareProfile(d.username, toast) },
                      ...(!isMe ? [
                        { label: 'Report', icon: <Flag className="h-4 w-4" />, onClick: () => setReport(true) },
                        ...(!d.is_blocked_by_me ? [{ label: 'Block', icon: <Ban className="h-4 w-4" />, onClick: () => setBlockOpen(true), danger: true }] : []),
                      ] : []),
                    ]} />
                  </div>
                </div>

                {d.bio && <p className="mt-3 max-w-2xl text-sm leading-relaxed text-neutral-300 sm:text-base">{d.bio}</p>}

                <div className="mt-4 flex flex-wrap gap-2">
                  {d.location && <span className="rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-medium text-neutral-200"><MapPin className="mr-1 inline h-3.5 w-3.5" />{d.location}</span>}
                  {d.profession && <span className="rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-medium text-neutral-200"><GraduationCap className="mr-1 inline h-3.5 w-3.5" />{d.profession}</span>}
                  <span className="rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-medium text-neutral-200">{capitalize(d.experience_level)}</span>
                  {d.languages.length > 0 && <span className="rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-medium text-neutral-200"><Globe className="mr-1 inline h-3.5 w-3.5" />{d.languages.join(', ')}</span>}
                </div>
                <p className="mt-3 text-xs text-neutral-400">Member since {longDate(d.created_at)}</p>
              </div>
            </div>
          </div>
        </div>

        <div className="border-t border-white/10 bg-[#0d0d0d] px-3 py-3 sm:px-5">
          <label className="sr-only" htmlFor="public-profile-section">Profile section</label>
          <select id="public-profile-section" value={tab} onChange={(event) => setTab(event.target.value as Tab)}
            className="h-10 w-full rounded-xl border border-white/15 bg-white/10 px-3 text-sm font-semibold text-white sm:hidden">
            {TABS.map((t) => <option key={t.key} value={t.key} className="bg-white text-ink">{t.label}</option>)}
          </select>
          <div className="hidden min-w-0 gap-1 overflow-x-auto sm:flex" role="tablist" aria-label="Profile sections">
            {TABS.map((t) => (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={tab === t.key}
                onClick={() => setTab(t.key)}
                className={`inline-flex h-11 min-w-fit shrink-0 flex-1 items-center justify-center gap-2 rounded-xl px-3 text-sm font-semibold transition-colors ${
                  tab === t.key ? 'bg-white text-black shadow-sm' : 'text-neutral-400 hover:bg-white/10 hover:text-white'
                }`}
              >
                <t.icon className="h-4 w-4" strokeWidth={1.8} />
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </Card>

      <div className="mt-4">
        <ProfileRatings profileId={d.id} allowRate={!isMe} />
      </div>

      <div className="mt-6">
        {tab === 'overview' && (
          <Card className="p-5">
            <div className="mb-4 flex items-center gap-2.5 border-b border-line pb-3">
              <Info className="h-6 w-6" />
              <h2 className="text-xl font-extrabold tracking-tight">Basic Information</h2>
            </div>
            <InfoRow icon={<User className="h-5 w-5" />} label="Full Name" value={name} />
            <InfoRow icon={<span className="text-lg">@</span>} label="Username" value={`@${d.username}`} />
            <InfoRow icon={<FileText className="h-5 w-5" />} label="Bio" value={d.bio || '—'} />
            <InfoRow icon={<MapPin className="h-5 w-5" />} label="Location" value={d.location || '—'} />
            <InfoRow icon={<GraduationCap className="h-5 w-5" />} label="Profession" value={d.profession || '—'} />
            <InfoRow icon={<Globe className="h-5 w-5" />} label="Languages" value={d.languages.join(', ') || '—'} />
            <InfoRow icon={<BookOpen className="h-5 w-5" />} label="Education" value={d.education || '—'} />
          </Card>
        )}

        {tab === 'skills' && (
          <div className="grid gap-5 md:grid-cols-2">
            <Block title="Skills I Know" icon={<Layers className="h-6 w-6" />} items={d.skills_known} />
            <Block title="Skills I Want to Learn" icon={<GraduationCap className="h-6 w-6" />} items={d.skills_wanted} />
          </div>
        )}

        {tab === 'learning' && (
          <div className="grid gap-5 md:grid-cols-2">
            <Block title="Learning Interests" icon={<BookOpen className="h-6 w-6" />} items={d.skills_wanted} />
            <GoalsCard education={d.education} goals={d.learning_goals} />
          </div>
        )}

        {tab === 'highlights' && <div className="space-y-4">
          <VerifiedSkills profileId={d.id} hideWhenEmpty={!isMe} />
          <ProfilePortfolio profileId={d.id} editable={isMe} />
        </div>}


      </div>

      <RequestModal target={req} onClose={() => setReq(null)} onSent={p.reload} />
      <ReportModal target={report ? { id: d.id, name } : null} onClose={() => setReport(false)} />
      <ConfirmDialog
        open={blockOpen}
        onClose={() => setBlockOpen(false)}
        loading={busy}
        danger
        confirmLabel="Block"
        title={`Block ${name}?`}
        text="They won't be able to find you, send requests or message you. You can unblock later in Settings."
        onConfirm={async () => {
          setBusy(true);
          try { await blockUser(d.id); toast(`${name} blocked`); setBlockOpen(false); p.reload(); }
          catch (e) { toast(toMessage(e), 'error'); }
          finally { setBusy(false); }
        }}
      />
    </div>
  );
}

function InfoRow({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="grid grid-cols-[22px_95px_minmax(0,1fr)] items-start gap-3 border-b border-line py-3 text-sm last:border-0 sm:grid-cols-[24px_110px_minmax(0,1fr)] sm:text-[15px]">
      {icon}
      <span className="font-semibold">{label}</span>
      <span className="break-words text-neutral-800">{value}</span>
    </div>
  );
}

function Block({ title, icon, items }: { title: string; icon: React.ReactNode; items: string[] }) {
  return (
    <Card className="p-5">
      <h2 className="mb-3 flex items-center gap-2.5 border-b border-line pb-3 text-xl font-extrabold tracking-tight">{icon}{title}</h2>
      {items.length ? <div className="flex flex-wrap gap-2">{items.map((s) => <Chip key={s} size="sm">{s}</Chip>)}</div> : <p className="text-sm text-mute">Nothing listed.</p>}
    </Card>
  );
}

function GoalsCard({ education, goals }: { education: string; goals: string }) {
  return (
    <Card className="p-5">
      <h2 className="mb-3 flex items-center gap-2.5 border-b border-line pb-3 text-xl font-extrabold tracking-tight"><Target className="h-6 w-6" />Education & Goals</h2>
      <p className="text-[15px]"><span className="font-semibold">Education: </span>{education || '—'}</p>
      <p className="mt-2 whitespace-pre-line text-[15px]"><span className="font-semibold">Learning goals: </span>{goals || '—'}</p>
    </Card>
  );
}
