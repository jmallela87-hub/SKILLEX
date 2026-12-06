import { useRef, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Activity, AtSign, BarChart3, BookOpen, Bookmark, Briefcase, Camera, ChevronRight, CircleCheck, Circle, Eye, FileText, Flag, GraduationCap, Info, Languages, Layers, MapPin, Pencil, Share2, Target, Trash2, User, Globe, Sparkles } from 'lucide-react';
import { useMe } from '@/hooks/useAuth';
import { useAsync } from '@/hooks/useAsync';
import { useToast } from '@/components/ui/Toast';
import { Avatar, Card, Chip, EmptyState, ErrorBox, Spinner } from '@/components/ui/Misc';
import { EditProfileModal, type EditSection } from '@/components/modals/EditProfileModal';
import { ActivityList } from './Home';
import { profileCompleteness, updateMyProfile } from '@/services/profiles';
import { uploadAvatar } from '@/services/storage';
import { getActivity, getSavedItems, removeSaved } from '@/services/social';
import { closePost, listMyPosts } from '@/services/posts';
import { toMessage } from '@/lib/errors';
import { capitalize, timeAgo } from '@/lib/format';
import { PREFERENCE_LABELS } from '@/lib/options';
import { ProfilePortfolio } from '@/components/profile/ProfilePortfolio';
import { VerifiedSkills } from '@/components/profile/VerifiedSkills';
import { ProfileRatings } from '@/components/profile/ProfileRatings';
import { WeeklyAvailability } from '@/components/profile/WeeklyAvailability';

type Tab = 'overview' | 'skills' | 'learning' | 'activity' | 'saved' | 'highlights';
const TABS: { key: Tab; label: string; icon: typeof User }[] = [
  { key: 'overview', label: 'Overview', icon: User }, { key: 'skills', label: 'Skills', icon: Layers },
  { key: 'learning', label: 'Learning', icon: BookOpen }, { key: 'activity', label: 'Activity', icon: BarChart3 },
  { key: 'saved', label: 'Saved', icon: Bookmark }, { key: 'highlights', label: 'Highlights', icon: Sparkles },
];

export function shareProfile(username: string, toast: (t: string, k?: 'success' | 'error') => void) {
  const url = `${window.location.origin}/u/${username}`;
  if (navigator.share) { navigator.share({ title: 'My SKILLEX profile', url }).catch(() => undefined); return; }
  navigator.clipboard?.writeText(url).then(() => toast('Profile link copied'), () => toast(url));
}

export function ProfileCover() {
  return (
    <div
      className="relative h-40 overflow-hidden rounded-t-2xl sm:h-44"
      style={{
        background: "radial-gradient(ellipse at 55% 55%, rgba(105,105,105,0.38) 0%, transparent 58%), radial-gradient(ellipse at 95% 0%, rgba(65,65,65,0.32), transparent 48%), linear-gradient(115deg, #030303 0%, #171717 48%, #080808 100%)"
      }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 800 180" preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
        <g fill="none" stroke="#fff" strokeOpacity=".12" strokeWidth="1.2">
          {Array.from({ length: 9 }).map((_, i) => <path key={i} d={`M0 ${120 - i * 6} C 200 ${40 + i * 8}, 420 ${190 - i * 10}, 800 ${30 + i * 9}`} />)}
        </g>
      </svg>
    </div>
  );
}

function SectionCard({ title, icon, onEdit, children }: { title: string; icon: ReactNode; onEdit?: () => void; children: ReactNode }) {
  return (
    <Card className="p-5">
      <div className="mb-4 flex items-center justify-between border-b border-line pb-3">
        <h2 className="flex items-center gap-2.5 text-xl font-extrabold tracking-tight">{icon}{title}</h2>
        {onEdit && <button onClick={onEdit} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-neutral-300 px-3 text-sm font-medium hover:border-ink"><Pencil className="h-3.5 w-3.5" />Edit</button>}
      </div>
      {children}
    </Card>
  );
}

function Row({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <div className="grid grid-cols-[20px_minmax(76px,100px)_minmax(0,1fr)] items-start gap-2 border-b border-line py-3 text-sm sm:grid-cols-[24px_100px_minmax(0,1fr)] sm:gap-3 sm:text-[15px] last:border-0">
      {icon}<span className="font-semibold">{label}</span><span className="text-neutral-800">{value || <span className="text-mute">Not set</span>}</span>
    </div>
  );
}

export default function MyProfile() {
  const { user, profile, refreshProfile } = useMe();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const tab = (TABS.some((t) => t.key === params.get('tab')) ? params.get('tab') : 'overview') as Tab;
  const [edit, setEdit] = useState<EditSection | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const { items, percent } = profileCompleteness(profile);
  const location = [profile.city, profile.country].filter(Boolean).join(', ');

  const onFile = async (file?: File) => {
    if (!file) return;
    setUploading(true);
    try { const path = await uploadAvatar(user.id, file); await updateMyProfile(user.id, { avatar_path: path }); await refreshProfile(); toast('Profile picture updated'); }
    catch (e) { toast(toMessage(e), 'error'); } finally { setUploading(false); if (fileRef.current) fileRef.current.value = ''; }
  };

  const sectionFor: Record<string, EditSection> = { basic: 'basic', education: 'education', skills: 'skills', learning: 'learning', languages: 'languages' };

  return (
    <div className="grid min-w-0 grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(320px,360px)] xl:gap-6">
      <div className="min-w-0">
        <Card className="overflow-hidden border-[#292929] !bg-[#080808] text-white">
          <div
            className="relative overflow-hidden px-5 pb-5 pt-6 sm:px-8 sm:pt-8"
            style={{
              background: "radial-gradient(ellipse at 75% 5%, rgba(130,130,130,0.28), transparent 48%), radial-gradient(ellipse at 15% 100%, rgba(65,65,65,0.2), transparent 45%), linear-gradient(125deg, #050505 0%, #191919 52%, #080808 100%)"
            }}
          >
            <svg viewBox="0 0 800 300" preserveAspectRatio="none"
              className="pointer-events-none absolute inset-0 h-full w-full opacity-30">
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
                <div className="shrink-0">
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    disabled={uploading}
                    aria-label="Change profile picture"
                    title="Click to change profile picture"
                    className="group relative block overflow-hidden rounded-full border-[4px] border-white/80 shadow-[0_0_30px_rgba(255,255,255,0.12)] disabled:cursor-wait"
                  >
                    <Avatar name={profile.full_name || profile.username} path={profile.avatar_path} size={116} dark />
                    <span className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-full bg-black/0 transition-colors group-hover:bg-black/50">
                      {uploading
                        ? <Spinner className="h-6 w-6 text-white" />
                        : <Camera className="h-7 w-7 text-white opacity-0 transition-opacity group-hover:opacity-100" />}
                    </span>
                  </button>
                  <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif"
                    className="hidden" onChange={(e) => void onFile(e.target.files?.[0])} />
                </div>

                <div className="min-w-0 flex-1">
                  <h1 className="break-words text-3xl font-black tracking-tight text-white sm:text-4xl">
                    {profile.full_name || profile.username}
                  </h1>
                  <p className="mt-1 text-base font-medium text-neutral-400">@{profile.username}</p>
                  {profile.bio && <p className="mt-3 max-w-2xl text-sm leading-relaxed text-neutral-300 sm:text-base">{profile.bio}</p>}

                  <div className="mt-4 flex flex-wrap gap-2">
                    {location && <span className="rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-medium text-neutral-200"><MapPin className="mr-1 inline h-3.5 w-3.5" />{location}</span>}
                    {profile.profession && <span className="rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-medium text-neutral-200"><GraduationCap className="mr-1 inline h-3.5 w-3.5" />{profile.profession}</span>}
                    {profile.languages.length > 0 && <span className="rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-medium text-neutral-200"><Globe className="mr-1 inline h-3.5 w-3.5" />{profile.languages.map((l) => l.name).join(', ')}</span>}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="border-t border-white/10 bg-[#0d0d0d] px-3 py-3 sm:px-5">
            <label className="sr-only" htmlFor="my-profile-section">Profile section</label>
            <select id="my-profile-section" value={tab} onChange={(event) => setParams({ tab: event.target.value })}
              className="h-10 w-full rounded-xl border border-white/15 bg-white/10 px-3 text-sm font-semibold text-white sm:hidden">
              {TABS.map((t) => <option key={t.key} value={t.key} className="bg-white text-ink">{t.label}</option>)}
            </select>
            <div className="hidden min-w-0 gap-1 overflow-x-auto sm:flex" role="tablist">
              {TABS.map((t) => (
                <button key={t.key} role="tab" aria-selected={tab === t.key}
                  onClick={() => setParams({ tab: t.key })}
                  className={`inline-flex h-11 min-w-fit shrink-0 flex-1 items-center justify-center gap-2 rounded-xl px-3 text-sm font-semibold transition-colors ${
                    tab === t.key
                      ? 'bg-white text-black shadow-sm'
                      : 'text-neutral-400 hover:bg-white/10 hover:text-white'
                  }`}>
                  <t.icon className="h-4 w-4" strokeWidth={1.8} />{t.label}
                </button>
              ))}
            </div>
          </div>
        </Card>
        <div className="mt-4">
          <ProfileRatings profileId={user.id} />
        </div>

        <div className="mt-6">
          {tab === 'overview' && (
            <div className="grid gap-5 lg:grid-cols-2">
              <SectionCard title="Basic Information" icon={<Info className="h-6 w-6" />} onEdit={() => setEdit('basic')}>
                <Row icon={<User className="h-5 w-5" />} label="Full Name" value={profile.full_name} />
                <Row icon={<AtSign className="h-5 w-5" />} label="Username" value={`@${profile.username}`} />
                <Row icon={<FileText className="h-5 w-5" />} label="Bio" value={profile.bio} />
                <Row icon={<Flag className="h-5 w-5" />} label="Country" value={profile.country} />
                <Row icon={<MapPin className="h-5 w-5" />} label="Location" value={[profile.city, profile.region].filter(Boolean).join(', ')} />
                <Row icon={<GraduationCap className="h-5 w-5" />} label="Education" value={profile.education} />
                <Row icon={<Briefcase className="h-5 w-5" />} label="Profession" value={profile.profession} />
              </SectionCard>
              <div className="space-y-5">
                <SectionCard title="Skills I Know" icon={<Layers className="h-6 w-6" />} onEdit={() => setEdit('skills')}>
                  <ChipList items={profile.skills.map((s) => s.name)} empty="No skills added yet." />
                </SectionCard>
                <SectionCard title="Skills I Want to Learn" icon={<GraduationCap className="h-6 w-6" />} onEdit={() => setEdit('learning')}>
                  <ChipList items={profile.learning.map((s) => s.name)} empty="Nothing here yet." />
                </SectionCard>
                <SectionCard title="Languages" icon={<Languages className="h-6 w-6" />} onEdit={() => setEdit('languages')}>
                  <ChipList items={profile.languages.map((l) => l.name)} empty="No languages added." />
                </SectionCard>
              </div>
            </div>
          )}
          {tab === 'skills' && <SkillsTab onEdit={() => setEdit('skills')} />}
          {tab === 'learning' && <LearningTab onEdit={() => setEdit('learning')} />}
          {tab === 'activity' && <ActivityTab />}
          {tab === 'saved' && <SavedTab />}
          {tab === 'highlights' && <div className="space-y-4">
            <VerifiedSkills profileId={user.id} />
            <ProfilePortfolio profileId={user.id} editable />
            <WeeklyAvailability userId={user.id} />
          </div>}
        </div>
      </div>

      <aside className="space-y-6">
        <Card className="p-5">
          <div className="flex items-center justify-between font-extrabold"><span className="text-xl tracking-tight">Profile Completeness</span><span className="text-lg">{percent}%</span></div>
          <div className="mt-3 h-3 overflow-hidden rounded-full bg-neutral-200"><div className="h-full rounded-full bg-ink" style={{ width: `${percent}%` }} /></div>
          <ul className="mt-4">
            {items.map((i) => (
              <li key={i.key}><button onClick={() => setEdit(sectionFor[i.key])} className="flex w-full items-center gap-3 py-2.5 text-left text-[16px] hover:underline">
                {i.done ? <CircleCheck className="h-6 w-6 fill-ink text-white" /> : <Circle className="h-6 w-6 text-neutral-400" />}
                <span className="flex-1">{i.label}</span><ChevronRight className="h-5 w-5" />
              </button></li>
            ))}
          </ul>
        </Card>
        <Card className="p-5">
          <h2 className="text-2xl font-extrabold tracking-tight">Quick Actions</h2>
          <div className="mt-4 space-y-3">
            <QA icon={<Pencil className="h-5 w-5" />} label="Edit Profile" onClick={() => setEdit('basic')} />
            <Link to={`/u/${profile.username}`} className="flex h-14 items-center gap-4 rounded-xl border border-line px-4 text-[17px] font-medium hover:border-ink"><Eye className="h-5 w-5" /><span className="flex-1">View Public Profile</span><ChevronRight className="h-5 w-5" /></Link>
            <QA icon={<Share2 className="h-5 w-5" />} label="Share Profile" onClick={() => shareProfile(profile.username, toast)} />
          </div>
          {!profile.discoverable && <p className="mt-3 text-xs text-mute">Profile discovery is off — only people you're connected with can open your profile. Change this in Settings → Privacy.</p>}
        </Card>
      </aside>

      <EditProfileModal open={!!edit} section={edit ?? 'basic'} onClose={() => setEdit(null)} />
    </div>
  );
}

function QA({ icon, label, onClick }: { icon: ReactNode; label: string; onClick: () => void }) {
  return <button onClick={onClick} className="flex h-14 w-full items-center gap-4 rounded-xl border border-line px-4 text-left text-[17px] font-medium hover:border-ink">{icon}<span className="flex-1">{label}</span><ChevronRight className="h-5 w-5" /></button>;
}

function ChipList({ items, empty }: { items: string[]; empty: string }) {
  return items.length ? <div className="flex flex-wrap gap-2">{items.map((s) => <Chip key={s} size="sm">{s}</Chip>)}</div> : <p className="text-sm text-mute">{empty}</p>;
}

function PostsList({ kind }: { kind: 'offer' | 'need' }) {
  const { user } = useMe();
  const toast = useToast();
  const posts = useAsync(() => listMyPosts(user.id), [user.id]);
  const rows = (posts.data ?? []).filter((p) => p.kind === kind);
  if (posts.loading) return <div className="flex justify-center py-6"><Spinner /></div>;
  if (posts.error) return <ErrorBox message={posts.error} onRetry={posts.reload} />;
  if (!rows.length) return <p className="text-sm text-mute">{kind === 'offer' ? 'You haven\'t offered a skill yet — use “Offer a Skill” on Home.' : 'No skill needs posted — use “Post a Skill Need” on Home.'}</p>;
  return (
    <ul className="divide-y divide-line">
      {rows.map((p) => (
        <li key={p.id} className="flex items-center gap-3 py-3">
          <div className="min-w-0 flex-1"><p className="font-semibold">{p.title}</p><p className="text-sm text-mute">{p.skill?.name} · {timeAgo(p.created_at)} · {p.status}</p></div>
          {p.status === 'open' && <button onClick={async () => { try { await closePost(kind, p.id); toast('Post closed'); posts.reload(); } catch (e) { toast(toMessage(e), 'error'); } }} className="text-sm font-semibold underline">Close</button>}
        </li>
      ))}
    </ul>
  );
}

function SkillsTab({ onEdit }: { onEdit: () => void }) {
  const { profile } = useMe();
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <SectionCard title="Skills I Know" icon={<Layers className="h-6 w-6" />} onEdit={onEdit}>
        <ChipList items={profile.skills.map((s) => s.name)} empty="No skills added yet." />
        <p className="mt-4 text-sm text-mute">Overall level: {capitalize(profile.experience_level)}</p>
      </SectionCard>
      <SectionCard title="My Skill Offers" icon={<Target className="h-6 w-6" />}><PostsList kind="offer" /></SectionCard>
    </div>
  );
}

function LearningTab({ onEdit }: { onEdit: () => void }) {
  const { profile } = useMe();
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <SectionCard title="Learning" icon={<BookOpen className="h-6 w-6" />} onEdit={onEdit}>
        <ChipList items={profile.learning.map((s) => s.name)} empty="No learning interests yet." />
        <h3 className="mt-5 text-sm font-bold uppercase tracking-wider text-mute">Goals</h3>
        <p className="mt-1 whitespace-pre-line text-[15px]">{profile.learning_goals || <span className="text-mute">No goals written yet.</span>}</p>
        <h3 className="mt-5 text-sm font-bold uppercase tracking-wider text-mute">Preferences</h3>
        <ChipList items={profile.learning_preferences.map((p) => PREFERENCE_LABELS[p])} empty="No preferences set." />
      </SectionCard>
      <SectionCard title="My Skill Needs" icon={<Target className="h-6 w-6" />}><PostsList kind="need" /></SectionCard>
    </div>
  );
}

function ActivityTab() {
  const { user } = useMe();
  const a = useAsync(() => getActivity(user.id, 50), [user.id]);
  if (a.loading) return <div className="flex justify-center py-10"><Spinner /></div>;
  if (a.error) return <ErrorBox message={a.error} onRetry={a.reload} />;
  if (!a.data?.length) return <EmptyState icon={Activity} title="No activity yet" text="Your requests, projects and communities will be listed here." />;
  return <ActivityList items={a.data} />;
}

function SavedTab() {
  const toast = useToast();
  const s = useAsync(getSavedItems, []);
  if (s.loading) return <div className="flex justify-center py-10"><Spinner /></div>;
  if (s.error) return <ErrorBox message={s.error} onRetry={s.reload} />;
  if (!s.data?.length) return <EmptyState icon={Bookmark} title="Nothing saved yet" text="Use the bookmark on people, projects, communities and skill posts in Explore." />;
  return (
    <Card className="divide-y divide-line">
      {s.data.map((i) => (
        <div key={i.id} className="flex items-center gap-4 px-5 py-4">
          <Bookmark className="h-5 w-5 shrink-0" />
          <div className="min-w-0 flex-1">
            {i.title && i.link ? <Link to={i.link} className="font-semibold hover:underline">{i.title}</Link> : <span className="font-semibold text-mute">No longer available</span>}
            <p className="text-sm text-mute">{i.subtitle} · saved {timeAgo(i.created_at)}</p>
          </div>
          <button aria-label="Remove from saved" onClick={async () => { try { await removeSaved(i.id); s.reload(); } catch (e) { toast(toMessage(e), 'error'); } }} className="rounded-lg p-2 hover:bg-soft"><Trash2 className="h-4 w-4" /></button>
        </div>
      ))}
    </Card>
  );
}
