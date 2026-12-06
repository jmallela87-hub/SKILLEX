import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeftRight, ArrowRight, ChevronRight, GraduationCap, Layers,
  Pencil, PlusSquare, Sparkles, Users, Activity, UserCheck,
  FolderPlus, CircleCheck, Megaphone
} from 'lucide-react';
import { useMe } from '@/hooks/useAuth';
import { useAsync } from '@/hooks/useAsync';
import { getActivity } from '@/services/social';
import { Card, Chip, EmptyState, ErrorBox, Spinner } from '@/components/ui/Misc';
import { PostSkillModal } from '@/components/modals/PostSkillModal';
import { CreateProjectModal } from '@/components/modals/CreateProjectModal';
import { EditProfileModal } from '@/components/modals/EditProfileModal';
import { timeAgo } from '@/lib/format';
import type { ActivityRow } from '@/types';

const ACTIVITY_ICON: Record<string, typeof Activity> = {
  request_sent: ArrowLeftRight, request_accepted: UserCheck,
  request_received_accepted: ArrowLeftRight, request_declined: ArrowLeftRight,
  project_created: FolderPlus, project_joined: Layers,
  community_created: Users, community_joined: Users,
  profile_completed: CircleCheck, skill_need_posted: Megaphone,
  skill_offer_posted: Megaphone,
};

const ACTIVITY_TITLE: Record<string, string> = {
  request_sent: 'Request Sent',
  request_accepted: 'Request Accepted',
  request_received_accepted: 'Skill Exchange Accepted',
  request_declined: 'Request Declined',
  project_created: 'Project Created',
  project_joined: 'Joined a Project',
  community_created: 'Community Created',
  community_joined: 'Joined a Community',
  profile_completed: 'Profile Completed',
  skill_need_posted: 'Skill Need Posted',
  skill_offer_posted: 'Skill Offered',
};

export function activityLink(a: ActivityRow): string {
  if (a.entity_type === 'skill_request') return '/messages';
  if (a.entity_type === 'project') return '/explore?tab=projects';
  if (a.entity_type === 'community') return '/explore?tab=communities';
  if (a.entity_type === 'skill_need' || a.entity_type === 'skill_offer') return '/explore?tab=skills';
  return '/profile';
}

export function ActivityList({ items }: { items: ActivityRow[] }) {
  return (
    <Card className="divide-y divide-line overflow-hidden">
      {items.map((a) => {
        const Icon = ACTIVITY_ICON[a.type] ?? Activity;
        return (
          <Link key={a.id} to={activityLink(a)}
            className="group flex min-w-0 items-center gap-3 px-4 py-4 transition hover:bg-soft sm:gap-4 sm:px-5">
            <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-line bg-white transition group-hover:border-ink sm:h-12 sm:w-12">
              <Icon className="h-5 w-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-bold">{ACTIVITY_TITLE[a.type] ?? 'Activity'}</span>
              <span className="block truncate text-sm text-neutral-600">{a.summary}</span>
            </span>
            <span className="hidden shrink-0 text-xs text-neutral-500 sm:block">{timeAgo(a.created_at)}</span>
            <ChevronRight className="h-5 w-5 shrink-0 transition-transform group-hover:translate-x-1" />
          </Link>
        );
      })}
    </Card>
  );
}

export default function Home() {
  const { user, profile } = useMe();
  const activity = useAsync(() => getActivity(user.id, 5), [user.id]);
  const [modal, setModal] = useState<null | 'need' | 'offer' | 'project' | 'edit'>(null);

  const firstName = (profile.full_name || profile.username).split(' ')[0];
  const learnIds = profile.learning.map((s) => s.id).join(',');
  const knowIds = profile.skills.map((s) => s.id).join(',');

  const cards = [
    {
      label: 'Learn a Skill',
      description: 'Find someone who can teach you',
      icon: GraduationCap,
      to: `/explore?tab=people&mode=teach${learnIds ? `&skills=${learnIds}` : ''}`,
    },
    {
      label: 'Skill Exchange',
      description: 'Exchange knowledge with others',
      icon: ArrowLeftRight,
      to: `/explore?tab=people&mode=learn${knowIds ? `&skills=${knowIds}` : ''}`,
    },
    {
      label: 'Find a Team',
      description: 'Work together on projects',
      icon: Users,
      to: '/explore?tab=projects',
    },
  ];

  return (
    <div className="min-w-0 space-y-7 sm:space-y-9">

      {/* Welcome banner */}
      <section className="relative overflow-hidden rounded-2xl bg-[#080808] px-5 py-7 text-white sm:px-8 sm:py-9">
        <div className="pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full border border-white/10" />
        <div className="pointer-events-none absolute -right-5 -top-12 h-56 w-56 rounded-full border border-white/10" />
        <div className="relative z-10 max-w-2xl">
          <p className="mb-3 text-[11px] font-bold uppercase tracking-[0.3em] text-neutral-400">
            SKILLEX / YOUR SPACE
          </p>
          <h1 className="text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl">
            Welcome back, {firstName} <span aria-hidden="true">👋</span>
          </h1>
          <p className="mt-3 max-w-lg text-sm leading-relaxed text-neutral-300 sm:text-base">
            Learn something new. Share what you know. Build something meaningful together.
          </p>
          <Link to="/explore"
            className="mt-6 inline-flex h-11 items-center gap-2 rounded-xl bg-white px-5 text-sm font-bold text-black transition hover:bg-neutral-200">
            Explore SKILLEX <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>

      {/* Main shortcuts */}
      <section>
        <div className="mb-4 flex items-end justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-neutral-500">GET STARTED</p>
            <h2 className="mt-1 text-2xl font-extrabold tracking-tight">Explore possibilities</h2>
          </div>
          <Link to="/explore" className="inline-flex items-center gap-1 text-sm font-semibold">
            Explore all <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {cards.map((c) => (
            <Link key={c.label} to={c.to}
              className="group flex min-h-36 min-w-0 items-start gap-4 rounded-2xl border border-line bg-white p-5 transition hover:border-black hover:shadow-md">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-black text-white">
                <c.icon className="h-6 w-6" strokeWidth={1.7} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-bold">{c.label}</span>
                <span className="mt-1 block text-sm leading-relaxed text-neutral-600">{c.description}</span>
                <ArrowRight className="mt-4 h-4 w-4 transition-transform group-hover:translate-x-1" />
              </span>
            </Link>
          ))}

          <div aria-disabled="true" title="AI Hub is coming soon"
            className="flex min-h-36 cursor-not-allowed items-start gap-4 rounded-2xl border border-dashed border-neutral-300 bg-neutral-50 p-5 text-neutral-500">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-neutral-300 bg-white">
              <Sparkles className="h-6 w-6" />
            </span>
            <span>
              <span className="block font-bold">AI Hub</span>
              <span className="mt-1 block text-sm">Intelligent skill tools</span>
              <span className="mt-3 inline-block rounded-full border border-neutral-300 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider">
                Coming soon
              </span>
            </span>
          </div>
        </div>
      </section>

      {/* Interests */}
      <section className="rounded-2xl border border-line bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-neutral-500">PERSONALIZED FOR YOU</p>
            <h2 className="mt-1 text-xl font-extrabold tracking-tight">Your Interests</h2>
          </div>
          <button onClick={() => setModal('edit')}
            className="inline-flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm font-semibold transition hover:border-black">
            <Pencil className="h-4 w-4" /> Edit
          </button>
        </div>
        <div className="mt-5 flex flex-wrap gap-2.5">
          {profile.learning.length === 0
            ? <p className="text-sm text-neutral-500">No learning interests yet — add some to get better matches.</p>
            : profile.learning.map((s) => (
              <Link key={s.id} to={`/explore?tab=people&mode=teach&skills=${s.id}`}>
                <Chip>{s.name}</Chip>
              </Link>
            ))}
        </div>
      </section>

      {/* Activity */}
      <section>
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-neutral-500">YOUR JOURNEY</p>
            <h2 className="mt-1 text-2xl font-extrabold tracking-tight">Recent Activity</h2>
          </div>
          <Link to="/profile?tab=activity" className="inline-flex items-center gap-2 text-sm font-semibold">
            View all <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
        {activity.loading
          ? <div className="flex justify-center rounded-2xl border border-line py-10"><Spinner /></div>
          : activity.error
            ? <ErrorBox message={activity.error} onRetry={activity.reload} />
            : !activity.data?.length
              ? <EmptyState icon={Activity} title="No activity yet" text="Send a skill request, post a need, or join a project — your real activity will show up here." />
              : <ActivityList items={activity.data} />}
      </section>

      {/* Quick actions and profile */}
      <section className="grid min-w-0 grid-cols-1 gap-5 lg:grid-cols-2">

        <Card className="p-5 sm:p-6">
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-neutral-500">DO SOMETHING</p>
          <h2 className="mt-1 text-2xl font-extrabold tracking-tight">Quick Actions</h2>
          <div className="mt-5 space-y-3">
            {([
              ['need', 'Post a Skill Need'],
              ['offer', 'Offer a Skill'],
              ['project', 'Create a Project'],
            ] as const).map(([k, label]) => (
              <button key={k} onClick={() => setModal(k)}
                className="flex h-14 w-full items-center gap-4 rounded-xl border border-line px-4 text-left text-sm font-semibold transition hover:border-black hover:bg-neutral-50">
                <PlusSquare className="h-5 w-5" />
                <span className="flex-1">{label}</span>
                <ChevronRight className="h-5 w-5" />
              </button>
            ))}
          </div>
        </Card>

        <Card className="p-5 sm:p-6">
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-neutral-500">YOUR EXPERTISE</p>
          <div className="mt-1 flex items-center justify-between gap-3">
            <h2 className="text-2xl font-extrabold tracking-tight">Skills I Can Teach</h2>
            <Link to="/profile" className="text-sm font-semibold underline underline-offset-4">View Profile</Link>
          </div>
          <p className="mt-2 text-sm text-neutral-600">Skills listed on my profile that I can teach to others.</p>
          <div className="mt-5 flex flex-wrap gap-2">
            {profile.skills.length === 0
              ? <p className="text-sm text-neutral-500">You haven't added any skills yet.</p>
              : profile.skills.slice(0, 8).map((skill) => (
                <Link key={skill.id} to={`/explore?tab=people&mode=learn&skills=${skill.id}`}>
                  <Chip>{skill.name}</Chip>
                </Link>
              ))}
          </div>
        </Card>
      </section>

      <PostSkillModal kind="need" open={modal === 'need'} onClose={() => setModal(null)} onDone={activity.reload} />
      <PostSkillModal kind="offer" open={modal === 'offer'} onClose={() => setModal(null)} onDone={activity.reload} />
      <CreateProjectModal open={modal === 'project'} onClose={() => setModal(null)} onDone={activity.reload} />
      <EditProfileModal open={modal === 'edit'} onClose={() => setModal(null)} section="learning" />
    </div>
  );
}
