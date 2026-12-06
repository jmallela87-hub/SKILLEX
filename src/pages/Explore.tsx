import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeftRight, Bookmark, BookmarkCheck, Ban, Clock, Filter, Flag, FolderOpen, Globe, Layers, MapPin, MessageSquare, MoreHorizontal, Plus, Search, User, UserPlus, Users, X } from 'lucide-react';
import { useMe } from '@/hooks/useAuth';
import { useDebounce } from '@/hooks/useDebounce';
import { useToast } from '@/components/ui/Toast';
import { Avatar, Card, Chip, EmptyState, ErrorBox, Pagination, Spinner } from '@/components/ui/Misc';
import { Button } from '@/components/ui/Button';
import { Menu } from '@/components/ui/Menu';
import { ConfirmDialog } from '@/components/ui/Modal';
import { RequestModal, type RequestTarget } from '@/components/modals/RequestModal';
import { ReportModal } from '@/components/modals/ReportModal';
import { CreateProjectModal } from '@/components/modals/CreateProjectModal';
import { CreateCommunityModal } from '@/components/modals/CreateCommunityModal';
import { PAGE_SIZE, listCommunities, listProjects, listSkillPosts, listVisibleLocations, searchPeople } from '@/services/explore';
import { listLanguages, listSkills } from '@/services/reference';
import { blockUser, getSavedIds, saveItem, unsaveItem } from '@/services/social';
import { requestJoinProject, leaveProject } from '@/services/projects';
import { joinCommunity, leaveCommunity } from '@/services/communities';
import { closePost } from '@/services/posts';
import { toMessage } from '@/lib/errors';
import { capitalize, timeAgo } from '@/lib/format';
import { COMMUNITY_CATEGORIES } from '@/lib/options';
import type { CommunityRow, Language, PersonResult, ProjectRow, SavedType, Skill, SkillPost } from '@/types';

type Tab = 'people' | 'skills' | 'projects' | 'communities';
const TABS: { key: Tab; label: string; icon: typeof User }[] = [
  { key: 'people', label: 'People', icon: User }, { key: 'skills', label: 'Skills', icon: Layers },
  { key: 'projects', label: 'Projects', icon: FolderOpen }, { key: 'communities', label: 'Communities', icon: Users },
];

interface Filters { teach: boolean; learn: boolean; skillIds: string[]; levels: string[]; location: string; languageId: string; category: string }
const EMPTY: Filters = { teach: false, learn: false, skillIds: [], levels: [], location: '', languageId: '', category: '' };

export default function Explore() {
  const { user, profile } = useMe();
  const toast = useToast();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab = (TABS.some((t) => t.key === params.get('tab')) ? params.get('tab') : 'people') as Tab;
  const q = params.get('q') ?? '';
  const debouncedQ = useDebounce(q, 250);

  const initial = (): Filters => {
    const mode = params.get('mode');
    return { ...EMPTY, teach: mode === 'teach', learn: mode === 'learn', skillIds: (params.get('skills') ?? '').split(',').filter(Boolean) };
  };
  const [draft, setDraft] = useState<Filters>(initial);
  const [applied, setApplied] = useState<Filters>(initial);
  const [sort, setSort] = useState<'recent' | 'name'>('recent');
  const [postKind, setPostKind] = useState<'offer' | 'need'>(params.get('kind') === 'need' ? 'need' : 'offer');
  const [page, setPage] = useState(0);
  const [reloadKey, setReloadKey] = useState(0);
  const [showFilters, setShowFilters] = useState(false);

  const [rows, setRows] = useState<unknown[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<Set<string>>(new Set());

  const [skills, setSkills] = useState<Skill[]>([]);
  const [languages, setLanguages] = useState<Language[]>([]);
  const [locations, setLocations] = useState<string[]>([]);

  const [requestTarget, setRequestTarget] = useState<RequestTarget | null>(null);
  const [reportTarget, setReportTarget] = useState<{ id: string; name: string } | null>(null);
  const [blockTarget, setBlockTarget] = useState<{ id: string; name: string } | null>(null);
  const [blocking, setBlocking] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);

  useEffect(() => {
    listSkills().then(setSkills).catch(() => undefined);
    listLanguages().then(setLanguages).catch(() => undefined);
    listVisibleLocations().then(setLocations).catch(() => undefined);
  }, []);

  // react to URL-driven filter changes (e.g. from Home cards)
  useEffect(() => { const f = initial(); setDraft(f); setApplied(f); setPage(0); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.get('mode'), params.get('skills')]);
  useEffect(() => { setPage(0); }, [tab, debouncedQ, applied, sort, postKind]);

  const savedType: SavedType = tab === 'people' ? 'profile' : tab === 'projects' ? 'project' : tab === 'communities' ? 'community' : postKind === 'offer' ? 'skill_offer' : 'skill_need';

  useEffect(() => {
    let alive = true;
    setLoading(true); setError(null);
    const run = async () => {
      switch (tab) {
        case 'people': {
          const mode = applied.teach && !applied.learn ? 'teach' : applied.learn && !applied.teach ? 'learn' : 'any';
          return searchPeople({ query: debouncedQ, skillIds: applied.skillIds, mode, levels: applied.levels, location: applied.location, languageId: applied.languageId || null, sort }, page);
        }
        case 'skills': return listSkillPosts(postKind, debouncedQ, applied.skillIds, page);
        case 'projects': return listProjects(debouncedQ, applied.skillIds, page);
        case 'communities': return listCommunities(debouncedQ, applied.category, page);
      }
    };
    Promise.all([run(), getSavedIds(user.id, savedType)])
      .then(([r, s]) => { if (alive) { setRows(r.rows); setTotal(r.total); setSaved(s); } })
      .catch((e) => alive && setError(toMessage(e)))
      .finally(() => alive && setLoading(false));
    return () => { alive = false; };
  }, [tab, debouncedQ, applied, sort, postKind, page, reloadKey, user.id, savedType]);

  const reload = () => setReloadKey((k) => k + 1);
  const setTab = (t: Tab) => { const p = new URLSearchParams(); p.set('tab', t); if (q) p.set('q', q); setParams(p); };
  const setQuery = (v: string) => { const p = new URLSearchParams(params); if (v) p.set('q', v); else p.delete('q'); setParams(p, { replace: true }); };

  const toggleSave = async (id: string) => {
    try {
      if (saved.has(id)) { await unsaveItem(user.id, savedType, id); setSaved((s) => { const n = new Set(s); n.delete(id); return n; }); toast('Removed from saved'); }
      else { await saveItem(user.id, savedType, id); setSaved((s) => new Set(s).add(id)); toast('Saved'); }
    } catch (e) { toast(toMessage(e), 'error'); }
  };
  const act = async (fn: () => Promise<unknown>, msg: string) => { try { await fn(); toast(msg); reload(); } catch (e) { toast(toMessage(e), 'error'); } };

  const myLearning = useMemo(() => new Set(profile.learning.map((s) => s.name.toLowerCase())), [profile.learning]);
  const activeFilterCount = applied.skillIds.length + applied.levels.length + (applied.teach ? 1 : 0) + (applied.learn ? 1 : 0) + (applied.location ? 1 : 0) + (applied.languageId ? 1 : 0) + (applied.category ? 1 : 0);

  const resultLabel = tab === 'skills' ? (postKind === 'offer' ? 'skill offers' : 'skill needs') : tab === 'people' ? (total === 1 ? 'person' : 'people') : tab;

  return (
    <div className="grid min-w-0 grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(300px,340px)] xl:gap-8">
      <div className="min-w-0">
        <h1 className="text-[clamp(1.9rem,5vw,3rem)] font-extrabold leading-tight tracking-tight">Explore</h1>
        <p className="mt-1 text-lg text-neutral-700">Discover people, skills and projects based on your interests.</p>

        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4" role="tablist">
          {TABS.map((t) => (
            <button key={t.key} role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}
              className={`flex h-12 min-w-0 items-center justify-center gap-2 rounded-xl border px-2 text-sm font-medium transition-colors sm:h-14 sm:gap-2.5 sm:px-3 sm:text-[17px] ${tab === t.key ? 'border-ink bg-ink text-white' : 'border-neutral-300 hover:border-ink'}`}>
              <t.icon className="h-5 w-5" strokeWidth={1.7} />{t.label}
            </button>
          ))}
        </div>

        <div className="relative mt-4 md:hidden">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2" />
          <input value={q} onChange={(e) => setQuery(e.target.value)} placeholder={`Search ${tab}…`} aria-label={`Search ${tab}`}
            className="h-11 w-full rounded-xl border border-neutral-300 pl-10 pr-3 focus:border-ink focus:outline-none" />
        </div>

        <div className="mt-5 flex min-w-0 flex-col items-stretch justify-between gap-3 border-t border-line pt-5 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="flex min-w-0 flex-wrap items-center gap-2 sm:gap-3">
            <p className="text-base font-medium sm:text-lg">{loading ? 'Searching…' : `${total} ${resultLabel}`}</p>
            {q && <Chip size="sm" onRemove={() => setQuery('')}>“{q}”</Chip>}
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-2 sm:gap-3">
            {tab === 'skills' && (
              <div className="flex rounded-xl border border-neutral-300 p-0.5 text-sm font-semibold">
                {(['offer', 'need'] as const).map((k) => <button key={k} onClick={() => setPostKind(k)} className={`h-9 rounded-lg px-3 ${postKind === k ? 'bg-ink text-white' : ''}`}>{k === 'offer' ? 'Offers' : 'Needs'}</button>)}
              </div>
            )}
            {tab === 'people' && (
              <label className="flex items-center gap-2 text-[15px]">Sort by:
                <select value={sort} onChange={(e) => setSort(e.target.value as 'recent' | 'name')} className="bg-transparent font-medium focus:outline-none">
                  <option value="recent">Recent</option><option value="name">Name</option>
                </select>
              </label>
            )}
            {(tab === 'projects' || tab === 'communities') && <Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={() => setCreateOpen(true)}>{tab === 'projects' ? 'Create Project' : 'Create Community'}</Button>}
            <button onClick={() => setShowFilters(true)} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-neutral-300 px-3 text-sm font-semibold xl:hidden">
              <Filter className="h-4 w-4" />Filters{activeFilterCount > 0 && ` (${activeFilterCount})`}
            </button>
          </div>
        </div>

        <div className="mt-4 space-y-3">
          {loading ? <div className="flex justify-center py-16"><Spinner className="h-6 w-6" /></div>
            : error ? <ErrorBox message={error} onRetry={reload} />
            : rows.length === 0 ? <EmptyResults tab={tab} filtered={!!(q || activeFilterCount)} onCreate={() => setCreateOpen(true)} postKind={postKind} />
            : tab === 'people' ? (rows as PersonResult[]).map((p) => (
                <PersonCard key={p.id} p={p} saved={saved.has(p.id)} exchange={p.skills_known.some((s) => myLearning.has(s.toLowerCase()))}
                  onRequest={(kind) => setRequestTarget({ id: p.id, name: p.full_name || p.username, kind })}
                  onMessage={() => navigate(`/messages?with=${p.id}`)} onView={() => navigate(`/u/${p.username}`)} onRespond={() => navigate('/messages?tab=requests')}
                  onSave={() => toggleSave(p.id)} onReport={() => setReportTarget({ id: p.id, name: p.full_name || p.username })}
                  onBlock={() => setBlockTarget({ id: p.id, name: p.full_name || p.username })} />))
            : tab === 'skills' ? (rows as SkillPost[]).map((s) => (
                <PostCard key={s.id} s={s} saved={saved.has(s.id)} onSave={() => toggleSave(s.id)}
                  onRequest={() => setRequestTarget({ id: s.author_id, name: s.author_name || s.author_username, kind: s.kind === 'offer' ? 'exchange' : 'connect' })}
                  onClose={() => act(() => closePost(s.kind, s.id), 'Post closed')} />))
            : tab === 'projects' ? (rows as ProjectRow[]).map((p) => (
                <ProjectCard key={p.id} p={p} saved={saved.has(p.id)} onSave={() => toggleSave(p.id)}
                  onJoin={() => act(() => requestJoinProject(p.id), 'Join request sent to the owner')}
                  onLeave={() => act(() => leaveProject(p.id), 'You left the project')}
                  onChat={() => navigate(`/messages?tab=projects&project=${p.id}`)} />))
            : (rows as CommunityRow[]).map((c) => (
                <CommunityCard key={c.id} c={c} saved={saved.has(c.id)} onSave={() => toggleSave(c.id)}
                  onJoin={() => act(() => joinCommunity(c.id, user.id), `Joined ${c.name}`)}
                  onLeave={() => act(() => leaveCommunity(c.id, user.id), `Left ${c.name}`)} />))}
        </div>
        {!loading && !error && <Pagination page={page} total={total} pageSize={PAGE_SIZE} onPage={(p) => { setPage(p); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />}
      </div>

      {/* Filters: sidebar on xl, sheet on smaller screens */}
      <div className={`${showFilters ? 'fixed inset-0 z-40 flex items-end bg-black/40 sm:items-center sm:justify-center' : 'hidden'} xl:static xl:block xl:bg-transparent`} onMouseDown={(e) => { if (e.target === e.currentTarget) setShowFilters(false); }}>
        <Card className="max-h-[min(85dvh,720px)] w-full overflow-y-auto rounded-t-2xl rounded-b-none p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:max-w-md sm:rounded-2xl sm:p-6 xl:sticky xl:top-[112px] xl:max-h-none xl:rounded-2xl xl:pb-6">
          <div className="flex items-center justify-between">
            <h2 className="text-2xl font-extrabold tracking-tight">Filters</h2>
            <div className="flex items-center gap-2">
              <button onClick={() => { setDraft(EMPTY); setApplied(EMPTY); }} className="text-[15px] font-medium">Clear All</button>
              <button onClick={() => setShowFilters(false)} className="rounded p-1 xl:hidden" aria-label="Close filters"><X className="h-5 w-5" /></button>
            </div>
          </div>
          {tab === 'people' && (
            <fieldset className="mt-5"><legend className="text-lg font-bold">Type</legend>
              <Check label="Can Teach" checked={draft.teach} onChange={(v) => setDraft({ ...draft, teach: v })} />
              <Check label="Wants to Learn" checked={draft.learn} onChange={(v) => setDraft({ ...draft, learn: v })} />
              <p className="mt-1 text-xs text-mute">Applies to the skills selected below.</p>
            </fieldset>
          )}
          {tab !== 'communities' && <SkillFilter all={skills} value={draft.skillIds} onChange={(v) => setDraft({ ...draft, skillIds: v })} />}
          {tab === 'people' && (<>
            <fieldset className="mt-5"><legend className="text-lg font-bold">Experience Level</legend>
              {['beginner', 'intermediate', 'advanced'].map((l) => (
                <Check key={l} label={capitalize(l)} checked={draft.levels.includes(l)} onChange={(v) => setDraft({ ...draft, levels: v ? [...draft.levels, l] : draft.levels.filter((x) => x !== l) })} />))}
            </fieldset>
            <FilterSelect label="Location" icon={<MapPin className="h-5 w-5" />} value={draft.location} onChange={(v) => setDraft({ ...draft, location: v })}
              options={[['', 'Any Location'], ...locations.map((l) => [l, l] as [string, string])]} />
            <FilterSelect label="Language" icon={<Globe className="h-5 w-5" />} value={draft.languageId} onChange={(v) => setDraft({ ...draft, languageId: v })}
              options={[['', 'Any Language'], ...languages.map((l) => [l.id, l.name] as [string, string])]} />
          </>)}
          {tab === 'communities' && (
            <FilterSelect label="Category" icon={<Layers className="h-5 w-5" />} value={draft.category} onChange={(v) => setDraft({ ...draft, category: v })}
              options={[['', 'Any Category'], ...COMMUNITY_CATEGORIES.map((c) => [c, c] as [string, string])]} />
          )}
          <Button full size="lg" className="mt-8" icon={<Filter className="h-5 w-5" />} onClick={() => { setApplied(draft); setShowFilters(false); }}>Apply Filters</Button>
        </Card>
      </div>

      <RequestModal target={requestTarget} onClose={() => setRequestTarget(null)} onSent={reload} />
      <ReportModal target={reportTarget} onClose={() => setReportTarget(null)} />
      <ConfirmDialog open={!!blockTarget} onClose={() => setBlockTarget(null)} loading={blocking} danger
        title={`Block ${blockTarget?.name}?`} text="They won't be able to find you, send requests or message you. Pending requests between you are cancelled. You can unblock later in Settings."
        confirmLabel="Block" onConfirm={async () => {
          if (!blockTarget) return; setBlocking(true);
          try { await blockUser(blockTarget.id); toast(`${blockTarget.name} blocked`); setBlockTarget(null); reload(); }
          catch (e) { toast(toMessage(e), 'error'); } finally { setBlocking(false); }
        }} />
      <CreateProjectModal open={createOpen && tab === 'projects'} onClose={() => setCreateOpen(false)} onDone={reload} />
      <CreateCommunityModal open={createOpen && tab === 'communities'} onClose={() => setCreateOpen(false)} onDone={reload} />
    </div>
  );
}

function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="mt-2.5 flex cursor-pointer items-center gap-3 text-[16px]">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="h-5 w-5 rounded border-neutral-400 accent-black" />{label}
    </label>
  );
}

function FilterSelect({ label, icon, value, onChange, options }: { label: string; icon: React.ReactNode; value: string; onChange: (v: string) => void; options: [string, string][] }) {
  return (
    <div className="mt-5">
      <p className="mb-2 text-lg font-bold">{label}</p>
      <div className="relative">
        <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2">{icon}</span>
        <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className="h-12 w-full appearance-none rounded-xl border border-neutral-300 bg-white pl-11 pr-9 text-[15px] focus:border-ink focus:outline-none">
          {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <svg className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m6 9 6 6 6-6" /></svg>
      </div>
    </div>
  );
}

function SkillFilter({ all, value, onChange }: { all: Skill[]; value: string[]; onChange: (v: string[]) => void }) {
  const [q, setQ] = useState('');
  const matches = q ? all.filter((s) => s.name.toLowerCase().includes(q.toLowerCase()) && !value.includes(s.id)).slice(0, 6) : [];
  const byId = useMemo(() => Object.fromEntries(all.map((s) => [s.id, s])), [all]);
  return (
    <div className="mt-5">
      <p className="mb-2 text-lg font-bold">Skills</p>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a skill..." aria-label="Search a skill"
          className="h-12 w-full rounded-xl border border-neutral-300 pl-11 pr-3 text-[15px] focus:border-ink focus:outline-none" />
      </div>
      {matches.length > 0 && (
        <div className="mt-1 rounded-xl border border-line py-1">
          {matches.map((s) => <button key={s.id} onClick={() => { onChange([...value, s.id]); setQ(''); }} className="block w-full px-3 py-2 text-left text-sm hover:bg-soft">{s.name}</button>)}
        </div>
      )}
      {value.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{value.map((id) => <Chip key={id} size="sm" onRemove={() => onChange(value.filter((x) => x !== id))}>{byId[id]?.name ?? '…'}</Chip>)}</div>}
    </div>
  );
}

function SaveButton({ saved, onClick }: { saved: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} aria-label={saved ? 'Unsave' : 'Save'} aria-pressed={saved} className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-neutral-300 hover:border-ink">
      {saved ? <BookmarkCheck className="h-5 w-5" /> : <Bookmark className="h-5 w-5" />}
    </button>
  );
}

function PersonCard({ p, saved, exchange, onRequest, onMessage, onRespond, onSave, onReport, onBlock, onView }: {
  onView: () => void; p: PersonResult; saved: boolean; exchange: boolean; onRequest: (k: 'exchange' | 'connect') => void; onMessage: () => void;
  onRespond: () => void; onSave: () => void; onReport: () => void; onBlock: () => void;
}) {
  const summary = [p.profession, p.skills_known.length ? `Can teach ${p.skills_known.slice(0, 2).join(', ')}` : '', p.skills_wanted.length ? `Wants to learn ${p.skills_wanted.slice(0, 2).join(', ')}` : ''].filter(Boolean).join(' • ');
  const tags = [...new Set([...p.skills_known, ...p.skills_wanted])].slice(0, 5);
  return (
    <Card className="p-5">
      <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-start">
        <Link to={`/u/${p.username}`} className="shrink-0"><Avatar name={p.full_name || p.username} path={p.avatar_path} size={64} /></Link>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-baseline gap-x-2"><Link to={`/u/${p.username}`} className="text-xl font-extrabold tracking-tight hover:underline">{p.full_name || p.username}</Link><span className="text-neutral-600">@{p.username}</span></p>
          {summary && <p className="mt-0.5 text-[15px] text-neutral-800">{summary}.</p>}
          <p className="mt-1 flex flex-wrap gap-x-4 text-xs text-mute">
            <span>{capitalize(p.experience_level)}</span>
            {p.location && <span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3" />{p.location}</span>}
            {p.languages.length > 0 && <span className="inline-flex items-center gap-1"><Globe className="h-3 w-3" />{p.languages.join(', ')}</span>}
          </p>
          {tags.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{tags.map((t) => <Chip key={t} size="sm">{t}</Chip>)}</div>}
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-2 sm:shrink-0">
          {p.request_state === 'connected' ? <Button variant="secondary" icon={<MessageSquare className="h-4 w-4" />} onClick={onMessage}>Message</Button>
            : p.request_state === 'pending_out' ? <Button variant="secondary" disabled icon={<Clock className="h-4 w-4" />}>Request sent</Button>
            : p.request_state === 'pending_in' ? <Button onClick={onRespond}>Respond</Button>
            : !p.can_request ? <Button variant="secondary" disabled title="This person isn't accepting requests from you">Not accepting</Button>
            : exchange && p.skills_known.length ? <Button icon={<ArrowLeftRight className="h-4 w-4" />} onClick={() => onRequest('exchange')}>Skill Exchange</Button>
            : <Button variant="secondary" icon={<UserPlus className="h-4 w-4" />} onClick={() => onRequest('connect')}>Connect</Button>}
          <Menu label={`More actions for ${p.full_name || p.username}`} trigger={<MoreHorizontal className="h-5 w-5" />} items={[
            { label: 'View profile', icon: <User className="h-4 w-4" />, onClick: onView },
            ...(p.request_state === 'none' && p.can_request ? [
              exchange ? { label: 'Connect instead', icon: <UserPlus className="h-4 w-4" />, onClick: () => onRequest('connect') }
                : p.skills_known.length ? { label: 'Skill Exchange', icon: <ArrowLeftRight className="h-4 w-4" />, onClick: () => onRequest('exchange') } : null,
            ].filter(Boolean) as { label: string; icon: JSX.Element; onClick: () => void }[] : []),
            { label: saved ? 'Unsave' : 'Save', icon: <Bookmark className="h-4 w-4" />, onClick: onSave },
            { label: 'Report', icon: <Flag className="h-4 w-4" />, onClick: onReport },
            { label: 'Block', icon: <Ban className="h-4 w-4" />, onClick: onBlock, danger: true },
          ]} />
        </div>
      </div>
    </Card>
  );
}

function PostCard({ s, saved, onSave, onRequest, onClose }: { s: SkillPost; saved: boolean; onSave: () => void; onRequest: () => void; onClose: () => void }) {
  return (
    <Card className="p-5">
      <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-start">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2"><Chip size="sm" active>{s.skill_name}</Chip><span className="text-xs font-semibold uppercase tracking-wide text-mute">{s.kind === 'offer' ? 'Offering' : 'Looking for'}</span></div>
          <p className="mt-2 text-lg font-bold">{s.title}</p>
          {s.description && <p className="mt-1 whitespace-pre-line text-[15px] text-neutral-700">{s.description}</p>}
          <Link to={`/u/${s.author_username}`} className="mt-3 inline-flex items-center gap-2 text-sm">
            <Avatar name={s.author_name || s.author_username} path={s.author_avatar} size={28} />
            <span className="font-semibold">{s.is_mine ? 'You' : s.author_name || s.author_username}</span><span className="text-mute">· {timeAgo(s.created_at)}</span>
          </Link>
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-2 sm:shrink-0">
          {s.is_mine ? <Button variant="secondary" onClick={onClose}>Close post</Button>
            : <Button icon={s.kind === 'offer' ? <ArrowLeftRight className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />} onClick={onRequest}>{s.kind === 'offer' ? 'Request Exchange' : 'Offer Help'}</Button>}
          <SaveButton saved={saved} onClick={onSave} />
        </div>
      </div>
    </Card>
  );
}

function ProjectCard({ p, saved, onSave, onJoin, onLeave, onChat }: { p: ProjectRow; saved: boolean; onSave: () => void; onJoin: () => void; onLeave: () => void; onChat: () => void }) {
  const full = p.member_count >= p.team_size;
  return (
    <Card className="p-5">
      <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-start">
        <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-line"><Layers className="h-6 w-6" /></span>
        <div className="min-w-0 flex-1">
          <p className="text-xl font-extrabold tracking-tight">{p.title}</p>
          <p className="text-sm text-mute">by <Link to={`/u/${p.owner_username}`} className="font-semibold text-ink hover:underline">{p.my_role === 'owner' ? 'you' : p.owner_name || p.owner_username}</Link> · {timeAgo(p.created_at)} · {p.status.replace('_', ' ')}</p>
          {p.description && <p className="mt-2 line-clamp-3 text-[15px] text-neutral-700">{p.description}</p>}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {p.skills.map((s) => <Chip key={s} size="sm">{s}</Chip>)}
            <span className="ml-1 inline-flex items-center gap-1 text-sm text-mute"><Users className="h-4 w-4" />{p.member_count}/{p.team_size} members</span>
          </div>
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-2 sm:shrink-0">
          {p.my_status === 'active' ? (<>
            <Button variant="secondary" icon={<MessageSquare className="h-4 w-4" />} onClick={onChat}>Team chat</Button>
            {p.my_role !== 'owner' && <Button variant="ghost" onClick={onLeave}>Leave</Button>}
          </>) : p.my_status === 'pending' ? <Button variant="secondary" disabled icon={<Clock className="h-4 w-4" />}>Requested</Button>
            : <Button onClick={onJoin} disabled={full || !['open', 'in_progress'].includes(p.status)}>{full ? 'Team full' : 'Request to Join'}</Button>}
          <SaveButton saved={saved} onClick={onSave} />
        </div>
      </div>
    </Card>
  );
}

function CommunityCard({ c, saved, onSave, onJoin, onLeave }: { c: CommunityRow; saved: boolean; onSave: () => void; onJoin: () => void; onLeave: () => void }) {
  return (
    <Card className="p-5">
      <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-start">
        <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-line"><Users className="h-6 w-6" /></span>
        <div className="min-w-0 flex-1">
          <p className="text-xl font-extrabold tracking-tight">{c.name}</p>
          <p className="text-sm text-mute">{c.category} · {c.member_count} {c.member_count === 1 ? 'member' : 'members'}</p>
          {c.description && <p className="mt-2 line-clamp-3 text-[15px] text-neutral-700">{c.description}</p>}
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-2 sm:shrink-0">
          {c.my_role === 'owner' ? <Button variant="secondary" disabled>Owner</Button>
            : c.is_member ? <Button variant="secondary" onClick={onLeave}>Leave</Button>
            : <Button onClick={onJoin} icon={<Plus className="h-4 w-4" />}>Join</Button>}
          <SaveButton saved={saved} onClick={onSave} />
        </div>
      </div>
    </Card>
  );
}

function EmptyResults({ tab, filtered, onCreate, postKind }: { tab: Tab; filtered: boolean; onCreate: () => void; postKind: 'offer' | 'need' }) {
  if (filtered) return <EmptyState icon={Search} title="No matches" text="Try removing a filter or searching for something broader." />;
  if (tab === 'people') return <EmptyState icon={User} title="No one to show yet" text="As more people join SKILLEX and complete their profiles, they'll appear here." />;
  if (tab === 'skills') return <EmptyState icon={Layers} title={postKind === 'offer' ? 'No skill offers yet' : 'No skill needs yet'} text="Use Quick Actions on Home to post the first one." />;
  if (tab === 'projects') return <EmptyState icon={FolderOpen} title="No projects yet" text="Start one and invite collaborators." action={<Button onClick={onCreate} icon={<Plus className="h-4 w-4" />}>Create Project</Button>} />;
  return <EmptyState icon={Users} title="No communities yet" text="Create the first interest-based group." action={<Button onClick={onCreate} icon={<Plus className="h-4 w-4" />}>Create Community</Button>} />;
}
