import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowLeftRight, Ban, Check, CheckCheck, CheckCircle2, Clock, Copy, Flag, Hourglass, Layers, MessageSquareMore, MoreHorizontal, Phone, Video, Search, SendHorizontal, User, UserPlus, X, Paperclip, Download, FileText } from 'lucide-react';
import { useMe } from '@/hooks/useAuth';
import { useBadges } from '@/hooks/useBadges';
import { useToast } from '@/components/ui/Toast';
import { Avatar, EmptyState, ErrorBox, Spinner, Badge } from '@/components/ui/Misc';
import { Button } from '@/components/ui/Button';
import { createVoiceCall, getConversationVoiceCalls, subscribeToConversationCalls, type VoiceCall } from '@/services/voiceCalls';
import { createVideoCall, getConversationVideoCalls, subscribeToConversationVideoCalls, type VideoCall } from '@/services/videoCalls';
import { Menu } from '@/components/ui/Menu';
import { ConfirmDialog, Modal } from '@/components/ui/Modal';
import { ReportModal } from '@/components/modals/ReportModal';
import { getMessages, getMyConversations, markRead, sendMessage, subscribeToMessages, MESSAGE_PAGE } from '@/services/messages';
import { cancelRequest, getMyRequests, respondToRequest } from '@/services/requests';
import { getJoinRequests, respondJoin } from '@/services/projects';
import { blockUser } from '@/services/social';
import { getProfileCards } from '@/services/profiles';
import { confirmSkillExchange, getSkillExchangeStatus, type SkillExchangeStatus } from '@/services/exchanges';
import { supabase } from '@/lib/supabase';
import { toMessage } from '@/lib/errors';
import {
  uploadChatFile,
  registerChatAttachment,
  removeUploadedChatFile,
  getMessageAttachments,
  downloadChatAttachment,
  getChatAttachmentPreviewUrl,
  type MessageAttachment,
} from '@/services/chatAttachments';
import { clockTime, dayLabel, listTime, timeAgo } from '@/lib/format';
import type { ConversationRow, Message, ProfileCard, ProjectJoinRequest, RequestRow } from '@/types';

type Tab = 'all' | 'requests' | 'exchanges' | 'projects';

function mergeMessages(current: Message[], incoming: Message[]): Message[] {
  const byId = new Map(current.map((message) => [message.id, message]));
  for (const message of incoming) byId.set(message.id, message);
  return [...byId.values()].sort((a, b) => {
    const timeOrder = new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
    return timeOrder || a.id.localeCompare(b.id);
  });
}

export default function Messages() {
  const { user } = useMe();
  const toast = useToast();
  const badges = useBadges();
  const [params, setParams] = useSearchParams();
  const tab = (['all', 'requests', 'exchanges', 'projects'].includes(params.get('tab') ?? '') ? params.get('tab') : 'all') as Tab;
  const selectedId = params.get('c');

  const [convs, setConvs] = useState<ConversationRow[] | null>(null);
  const [requests, setRequests] = useState<RequestRow[]>([]);
  const [joinReqs, setJoinReqs] = useState<ProjectJoinRequest[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    try {
      const [c, r, j] = await Promise.all([getMyConversations(), getMyRequests(), getJoinRequests()]);
      setConvs(c); setRequests(r); setJoinReqs(j); setError(null);
      return c;
    } catch (e) { setError(toMessage(e)); return null; }
  }, []);

  useEffect(() => { void loadAll(); }, [loadAll]);

  // Resolve ?with=<userId> or ?project=<projectId> into a conversation id
  useEffect(() => {
    if (!convs) return;
    const withId = params.get('with'); const projectId = params.get('project');
    if (!withId && !projectId) return;
    const match = convs.find((c) => (withId && c.other_id === withId) || (projectId && c.project_id === projectId));
    const p = new URLSearchParams(params); p.delete('with'); p.delete('project');
    if (match) p.set('c', match.id);
    setParams(p, { replace: true });
  }, [convs, params, setParams]);

  // Realtime: any new message I can read refreshes the list (ordering, previews, unread counts)
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const ch = subscribeToMessages(() => { clearTimeout(t); t = setTimeout(() => void loadAll(), 250); });
    return () => { clearTimeout(t); void supabase.removeChannel(ch); };
  }, [loadAll]);

  const setTab = (t: Tab) => { const p = new URLSearchParams(params); p.set('tab', t); setParams(p); };
  const select = (id: string | null) => { const p = new URLSearchParams(params); if (id) p.set('c', id); else p.delete('c'); setParams(p); };

  const incoming = requests.filter((r) => r.direction === 'incoming' && r.status === 'pending');
  const outgoing = requests.filter((r) => r.direction === 'outgoing' && r.status === 'pending');
  const requestCount = incoming.length + joinReqs.length;

  const filtered = useMemo(() => {
    const s = search.trim().toLowerCase();
    return (convs ?? []).filter((c) => (tab === 'all' || (tab === 'exchanges' && c.kind === 'exchange') || (tab === 'projects' && c.kind === 'project'))
      && (!s || [c.other_name, c.other_username, c.project_title, c.last_message].some((v) => v?.toLowerCase().includes(s))));
  }, [convs, tab, search]);

  const selected = convs?.find((c) => c.id === selectedId) ?? null;

  const respond = async (r: RequestRow, accept: boolean) => {
    setBusy(r.id);
    try {
      const convId = await respondToRequest(r.id, accept);
      toast(accept ? `You and ${r.other_name || r.other_username} are connected` : 'Request declined');
      await loadAll(); void badges.refresh();
      if (accept && convId) { const p = new URLSearchParams(); p.set('tab', r.kind === 'exchange' ? 'exchanges' : 'all'); p.set('c', convId); setParams(p); }
    } catch (e) { toast(toMessage(e), 'error'); } finally { setBusy(null); }
  };
  const respondProject = async (j: ProjectJoinRequest, accept: boolean) => {
    setBusy(j.member_id);
    try { await respondJoin(j.member_id, accept); toast(accept ? `${j.full_name || j.username} joined ${j.project_title}` : 'Join request declined'); await loadAll(); void badges.refresh(); }
    catch (e) { toast(toMessage(e), 'error'); } finally { setBusy(null); }
  };
  const cancel = async (r: RequestRow) => {
    setBusy(r.id);
    try { await cancelRequest(r.id); toast('Request cancelled'); await loadAll(); } catch (e) { toast(toMessage(e), 'error'); } finally { setBusy(null); }
  };

  return (
    <div className="messages-layout grid min-w-0 gap-4 lg:h-[calc(100dvh-136px)] lg:grid-cols-[minmax(300px,380px)_minmax(0,1fr)] lg:gap-5">
      <section className={`min-h-0 flex-col ${selected ? 'hidden lg:flex' : 'flex'}`}>
        <div className="mb-1"><p className="mb-1 text-[10px] font-bold uppercase tracking-[0.16em] text-neutral-500 sm:text-xs">Stay connected</p><h1 className="text-[clamp(1.8rem,5vw,2.5rem)] font-extrabold leading-tight tracking-tight">Messages</h1>
        <p className="mt-1 text-sm text-neutral-600 sm:text-[15px]">Your conversations and requests.</p></div>
        <div className="mt-3 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="tablist">
          {(['all', 'requests', 'exchanges', 'projects'] as Tab[]).map((t) => (
            <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
              className={`inline-flex h-9 shrink-0 items-center gap-2 rounded-xl border px-3 text-[13px] font-semibold transition sm:px-4 ${tab === t ? 'border-ink bg-ink text-white shadow-sm' : 'border-neutral-200 bg-white text-neutral-600 hover:border-neutral-400 hover:text-ink'}`}>
              {t[0].toUpperCase() + t.slice(1)}
              {t === 'requests' && requestCount > 0 && <span className={tab === t ? '[&>span]:bg-white [&>span]:text-ink' : ''}><Badge count={requestCount} /></span>}
            </button>
          ))}
        </div>
        {tab !== 'requests' && (
          <div className="relative mt-2.5">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search conversations" aria-label="Search conversations"
              className="h-10 w-full rounded-xl border border-neutral-200 bg-white pl-10 pr-3 text-sm transition placeholder:text-neutral-400 focus:border-neutral-500 focus:outline-none focus:ring-2 focus:ring-neutral-100" />
          </div>
        )}
        <div className="mt-3 min-h-0 flex-1 overflow-y-auto rounded-2xl border border-line bg-white p-2 shadow-[0_4px_18px_rgba(0,0,0,0.035)] lg:p-2">
          {error ? <ErrorBox message={error} onRetry={() => void loadAll()} />
            : convs === null ? <div className="flex justify-center py-12"><Spinner /></div>
            : tab === 'requests' ? (
              <RequestsPanel incoming={incoming} outgoing={outgoing} joinReqs={joinReqs} busy={busy}
                onRespond={respond} onRespondProject={respondProject} onCancel={cancel} />
            ) : filtered.length === 0 ? (
              <EmptyState icon={MessageSquareMore} title={search ? 'No conversations match' : 'No conversations yet'}
                text={search ? 'Try a different name.' : tab === 'projects' ? 'Create or join a project to get a team chat.' : 'When someone accepts your skill request (or you accept theirs), you can message here.'}
                action={!search && <Link to="/explore" className="inline-flex h-10 items-center rounded-xl bg-ink px-4 text-sm font-semibold text-white">Find people</Link>} />
            ) : (
              <ul className="space-y-1">
                {filtered.map((c) => <ConversationItem key={c.id} c={c} me={user.id} active={c.id === selectedId} onClick={() => select(c.id)} />)}
              </ul>
            )}
        </div>
      </section>

      <section className={`min-h-[calc(100dvh-148px)] min-w-0 lg:min-h-0 ${selected ? 'block' : 'hidden lg:block'}`}>
        {selected ? <ChatPane key={selected.id} conv={selected} onBack={() => select(null)} onChanged={loadAll} />
          : <div className="hidden h-full items-center justify-center rounded-2xl border border-line lg:flex">
              <div className="text-center text-mute"><MessageSquareMore className="mx-auto h-10 w-10" strokeWidth={1.4} /><p className="mt-2">Select a conversation</p></div>
            </div>}
      </section>
    </div>
  );
}

function KindPill({ kind }: { kind: ConversationRow['kind'] }) {
  if (kind === 'exchange') return <span className="inline-flex items-center gap-1 rounded-full border border-neutral-300 px-2.5 py-0.5 text-xs font-semibold"><ArrowLeftRight className="h-3 w-3" />Exchange</span>;
  if (kind === 'project') return <span className="inline-flex items-center gap-1 rounded-full border border-neutral-300 px-2.5 py-0.5 text-xs font-semibold"><Layers className="h-3 w-3" />Project</span>;
  return <span className="inline-flex items-center gap-1 rounded-full border border-neutral-300 px-2.5 py-0.5 text-xs font-semibold"><Check className="h-3 w-3" />Connected</span>;
}

function ConversationItem({ c, me, active, onClick }: { c: ConversationRow; me: string; active: boolean; onClick: () => void }) {
  const name = c.kind === 'project' ? c.project_title ?? 'Project' : c.other_name || c.other_username || 'Deleted user';
  const preview = c.last_message
    ? `${c.last_sender_id === me ? 'You: ' : ''}${c.last_message === '[Attachment]' ? '📎 Attachment' : c.last_message}`
    : 'No messages yet — say hello';
  return (
    <li>
      <button onClick={onClick} aria-current={active} className={`flex min-w-0 w-full items-center gap-3 rounded-xl px-3 py-3 text-left transition-all sm:gap-3 sm:px-3 sm:py-3 ${active ? 'bg-neutral-100 shadow-sm' : 'hover:bg-neutral-50'} border-b border-transparent`}>
        {c.kind === 'project' ? <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-neutral-200 sm:h-14 sm:w-14"><Layers className="h-6 w-6" /></span>
          : <Avatar name={name} path={c.other_avatar} size={56} />}
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2"><span className="truncate text-[17px] font-bold">{name}</span><KindPill kind={c.kind} /></span>
          <span className={`mt-0.5 block truncate text-[15px] ${c.unread_count ? 'font-semibold text-ink' : 'text-neutral-700'}`}>{preview}</span>
        </span>
        <span className="flex shrink-0 flex-col items-end gap-1.5">
          <span className="text-sm text-neutral-600">{listTime(c.last_message_at)}</span>
          <Badge count={c.unread_count} />
        </span>
      </button>
    </li>
  );
}

function RequestsPanel({ incoming, outgoing, joinReqs, busy, onRespond, onRespondProject, onCancel }: {
  incoming: RequestRow[]; outgoing: RequestRow[]; joinReqs: ProjectJoinRequest[]; busy: string | null;
  onRespond: (r: RequestRow, a: boolean) => void; onRespondProject: (j: ProjectJoinRequest, a: boolean) => void; onCancel: (r: RequestRow) => void;
}) {
  if (!incoming.length && !outgoing.length && !joinReqs.length)
    return <EmptyState icon={Hourglass} title="No pending requests" text="Skill exchange, connection and project join requests will appear here." />;
  const label = (r: RequestRow) => r.kind === 'exchange' ? `${r.direction === 'incoming' ? 'Teaches' : 'You teach'} ${r.offered_skill ?? '—'} ↔ ${r.direction === 'incoming' ? 'wants' : 'you learn'} ${r.requested_skill ?? '—'}` : 'Connection request';
  return (
    <div className="space-y-6">
      {incoming.length > 0 && <div>
        <h2 className="mb-2 text-sm font-bold uppercase tracking-wider text-mute">Received</h2>
        <ul className="space-y-3">{incoming.map((r) => (
          <li key={r.id} className="rounded-2xl border border-line p-4">
            <div className="flex items-start gap-3">
              <Link to={`/u/${r.other_username}`}><Avatar name={r.other_name || r.other_username} path={r.other_avatar} size={48} /></Link>
              <div className="min-w-0 flex-1">
                <p className="font-bold">{r.other_name || r.other_username} <span className="font-normal text-mute">· {timeAgo(r.created_at)}</span></p>
                <p className="mt-0.5 inline-flex items-center gap-1 rounded-full border border-neutral-300 px-2.5 py-0.5 text-xs font-semibold">{r.kind === 'exchange' ? <ArrowLeftRight className="h-3 w-3" /> : <UserPlus className="h-3 w-3" />}{label(r)}</p>
                {r.message && <p className="mt-2 whitespace-pre-line text-[15px] text-neutral-800">“{r.message}”</p>}
              </div>
            </div>
            <div className="mt-3 flex gap-2">
              <Button size="sm" loading={busy === r.id} icon={<Check className="h-4 w-4" />} onClick={() => onRespond(r, true)}>Accept</Button>
              <Button size="sm" variant="secondary" disabled={busy === r.id} icon={<X className="h-4 w-4" />} onClick={() => onRespond(r, false)}>Decline</Button>
            </div>
          </li>))}</ul>
      </div>}
      {joinReqs.length > 0 && <div>
        <h2 className="mb-2 text-sm font-bold uppercase tracking-wider text-mute">Project join requests</h2>
        <ul className="space-y-3">{joinReqs.map((j) => (
          <li key={j.member_id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-line p-4">
            <Avatar name={j.full_name || j.username} path={j.avatar_path} size={44} />
            <p className="min-w-0 flex-1"><span className="font-bold">{j.full_name || j.username}</span> wants to join <span className="font-semibold">{j.project_title}</span><span className="block text-xs text-mute">{timeAgo(j.created_at)}</span></p>
            <Button size="sm" loading={busy === j.member_id} onClick={() => onRespondProject(j, true)}>Approve</Button>
            <Button size="sm" variant="secondary" disabled={busy === j.member_id} onClick={() => onRespondProject(j, false)}>Decline</Button>
          </li>))}</ul>
      </div>}
      {outgoing.length > 0 && <div>
        <h2 className="mb-2 text-sm font-bold uppercase tracking-wider text-mute">Sent</h2>
        <ul className="space-y-3">{outgoing.map((r) => (
          <li key={r.id} className="flex items-center gap-3 rounded-2xl border border-line p-4">
            <Avatar name={r.other_name || r.other_username} path={r.other_avatar} size={44} />
            <div className="min-w-0 flex-1"><p className="font-bold">{r.other_name || r.other_username}</p><p className="truncate text-sm text-mute"><Clock className="mr-1 inline h-3 w-3" />{label(r)} · {timeAgo(r.created_at)}</p></div>
            <Button size="sm" variant="ghost" loading={busy === r.id} onClick={() => onCancel(r)}>Cancel</Button>
          </li>))}</ul>
      </div>}
    </div>
  );
}

function ChatPane({ conv, onBack, onChanged }: { conv: ConversationRow; onBack: () => void; onChanged: () => Promise<unknown> }) {
  const { user } = useMe();
  const navigate = useNavigate();
  const toast = useToast();
  const badges = useBadges();
  const [messages, setMessages] = useState<Message[] | null>(null);
  const [attachments, setAttachments] = useState<Record<string, MessageAttachment[]>>({});
  const [previewUrls, setPreviewUrls] = useState<Record<string, string>>({});
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [calls, setCalls] = useState<VoiceCall[]>([]);
  const [videoCalls, setVideoCalls] = useState<VideoCall[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [senders, setSenders] = useState<Record<string, ProfileCard>>({});
  const [report, setReport] = useState(false);
  const [blockOpen, setBlockOpen] = useState(false);
  const [exchangeOpen, setExchangeOpen] = useState(false);
  const [blocking, setBlocking] = useState(false);
  const [isOnline, setIsOnline] = useState(() => typeof navigator === 'undefined' || navigator.onLine);
  const [readReceipt, setReadReceipt] = useState<{ readCount: number; memberCount: number } | null>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const isProject = conv.kind === 'project';
  const title = isProject ? conv.project_title ?? 'Project' : conv.other_name || conv.other_username || 'Deleted user';

  const read = useCallback(() => { void markRead(conv.id).then(() => { void badges.refresh(); void onChanged(); }).catch(() => undefined); }, [conv.id, badges, onChanged]);
  const refreshReadReceipt = useCallback(async (rows: Message[]) => {
    const latestMine = [...rows].reverse().find((message) => message.sender_id === user.id);
    if (!latestMine) { setReadReceipt(null); return; }
    const { data, error: receiptError } = await supabase.from('conversation_members')
      .select('user_id,last_read_at').eq('conversation_id', conv.id).neq('user_id', user.id);
    if (receiptError || !data) return;
    const readers = data.filter((member) => new Date(member.last_read_at).getTime() >= new Date(latestMine.created_at).getTime()).length;
    setReadReceipt({ readCount: readers, memberCount: data.length });
  }, [conv.id, user.id]);

  useEffect(() => {
    let alive = true;
    getMessages(conv.id).then((m) => { if (!alive) return; setMessages((current) => mergeMessages(current ?? [], m)); setHasMore(m.length === MESSAGE_PAGE); setTimeout(() => bottom.current?.scrollIntoView(), 0); })
      .catch((e) => alive && setError(toMessage(e)));
    if (conv.unread_count) read();
    getConversationVoiceCalls(conv.id)
      .then((rows) => { if (alive) setCalls(rows); })
      .catch((e) => { if (alive) toast(toMessage(e), 'error'); });
    getConversationVideoCalls(conv.id)
      .then((rows) => { if (alive) setVideoCalls(rows); })
      .catch((e) => { if (alive) toast(toMessage(e), 'error'); });

    const callChannel = subscribeToConversationCalls(conv.id, (call) => {
      setCalls((prev) => {
        const next = prev.filter((item) => item.id !== call.id);
        return [...next, call].sort(
          (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
        );
      });
    });
    const videoCallChannel = subscribeToConversationVideoCalls(conv.id, (call) => {
      setVideoCalls((prev) => {
        const next = prev.filter((item) => item.id !== call.id);
        return [...next, call].sort(
          (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
        );
      });
    });

    const ch = subscribeToMessages((m) => {
      setMessages((prev) => mergeMessages(prev ?? [], [m]));
      if (m.sender_id !== user.id) read();
      setTimeout(() => bottom.current?.scrollIntoView({ behavior: 'smooth' }), 30);
    }, conv.id);
    return () => {
      alive = false;
      void supabase.removeChannel(ch);
      void supabase.removeChannel(callChannel);
      void supabase.removeChannel(videoCallChannel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conv.id]);

  useEffect(() => {
    const handleOffline = () => setIsOnline(false);
    const handleOnline = () => {
      setIsOnline(true);
      void getMessages(conv.id).then((rows) => {
        setMessages((current) => mergeMessages(current ?? [], rows));
        setHasMore(rows.length === MESSAGE_PAGE);
        read();
      }).catch((e) => toast(toMessage(e), 'error'));
    };
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, [conv.id, read, onChanged, toast]);

  useEffect(() => {
    if (!messages?.length) { setReadReceipt(null); return; }
    void refreshReadReceipt(messages);
    const timer = window.setInterval(() => void refreshReadReceipt(messages), 15000);
    return () => window.clearInterval(timer);
  }, [messages, refreshReadReceipt]);

  useEffect(() => {
    if (!messages?.length) return;
    let alive = true;

    getMessageAttachments(messages.map((message) => message.id))
      .then((rows) => {
        if (!alive) return;
        const grouped: Record<string, MessageAttachment[]> = {};
        for (const row of rows) {
          (grouped[row.message_id] ??= []).push(row);
        }
        setAttachments((current) => ({ ...current, ...grouped }));
      })
      .catch((e) => {
        if (alive) toast(toMessage(e), 'error');
      });

    return () => { alive = false; };
  }, [messages, toast]);

  useEffect(() => {
    const files = Object.values(attachments).flat();
    const supported = files.filter(
      (file) =>
        file.mime_type.startsWith('image/') ||
        file.mime_type === 'application/pdf',
    );

    let alive = true;

    Promise.all(
      supported
        .filter((file) => !previewUrls[file.id])
        .map(async (file) => {
          try {
            const url = await getChatAttachmentPreviewUrl(file);
            if (alive) {
              setPreviewUrls((current) => ({
                ...current,
                [file.id]: url,
              }));
            }
          } catch {
            // Keep the normal download card if preview generation fails.
          }
        }),
    );

    return () => { alive = false; };
  }, [attachments, previewUrls]);

  useEffect(() => {
    if (!isProject || !messages) return;
    const ids = [...new Set(messages.map((m) => m.sender_id).filter((x): x is string => !!x && !senders[x]))];
    if (ids.length) getProfileCards(ids).then((c) => setSenders((s) => ({ ...s, ...c }))).catch(() => undefined);
  }, [messages, isProject, senders]);

  const loadOlder = async () => {
    if (!messages?.length) return;
    setLoadingOlder(true);
    const h = scroller.current?.scrollHeight ?? 0;
    try {
      const older = await getMessages(conv.id, messages[0].created_at);
      setMessages((current) => mergeMessages(current ?? [], older)); setHasMore(older.length === MESSAGE_PAGE);
      requestAnimationFrame(() => { if (scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight - h; });
    } catch (e) { toast(toMessage(e), 'error'); } finally { setLoadingOlder(false); }
  };

  const send = async (e: FormEvent) => {
    e.preventDefault();
    const body = text.trim();
    const file = selectedFile;

    if ((!body && !file) || sending) return;
    if (body.length > 4000) {
      toast('Message is too long (max 4000 characters).', 'error');
      return;
    }

    setSending(true);
    let uploaded: Awaited<ReturnType<typeof uploadChatFile>> | null = null;

    try {
      if (file) {
        uploaded = await uploadChatFile(conv.id, user.id, file);
      }

      const message = await sendMessage(
        conv.id,
        user.id,
        body || '[Attachment]',
      );

      if (uploaded) {
        try {
          const attachment = await registerChatAttachment(
            message.id,
            conv.id,
            user.id,
            uploaded,
          );
          setAttachments((current) => ({
            ...current,
            [message.id]: [attachment],
          }));
        } catch (error) {
          await removeUploadedChatFile(uploaded.storage_path);
          throw error;
        }
      }

      setMessages((current) => mergeMessages(current ?? [], [message]));
      setText('');
      setSelectedFile(null);
      setTimeout(() => bottom.current?.scrollIntoView({ behavior: 'smooth' }), 30);
      void onChanged();
    } catch (error) {
      if (uploaded) {
        await removeUploadedChatFile(uploaded.storage_path).catch(() => undefined);
      }
      toast(toMessage(error), 'error');
    } finally {
      setSending(false);
    }
  };

  const grouped = useMemo(() => {
    type ChatEvent =
      | { type: 'message'; created_at: string; message: Message }
      | { type: 'call'; created_at: string; call: VoiceCall }
      | { type: 'videoCall'; created_at: string; call: VideoCall };

    const events: ChatEvent[] = [
      ...(messages ?? []).map((message): ChatEvent => ({
        type: 'message', created_at: message.created_at, message,
      })),
      ...calls.map((call): ChatEvent => ({
        type: 'call', created_at: call.created_at, call,
      })),
      ...videoCalls.map((call): ChatEvent => ({
        type: 'videoCall', created_at: call.created_at, call,
      })),
    ].sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());

    const out: { day: string; items: ChatEvent[] }[] = [];
    for (const event of events) {
      const day = dayLabel(event.created_at);
      if (!out.length || out[out.length - 1].day !== day) {
        out.push({ day, items: [event] });
      } else {
        out[out.length - 1].items.push(event);
      }
    }
    return out;
  }, [messages, calls, videoCalls]);
  const latestOwnMessage = messages?.filter((message) => message.sender_id === user.id).slice(-1)[0] ?? null;

  return (
      <div className="fixed inset-x-0 top-16 bottom-[68px] z-20 flex min-h-0 flex-col overflow-hidden border-y border-neutral-200 bg-white lg:static lg:inset-auto lg:z-auto lg:h-full lg:min-h-0 lg:rounded-2xl lg:border lg:shadow-[0_8px_30px_rgba(0,0,0,0.06)]">
      <header className="relative z-20 flex min-w-0 shrink-0 items-center gap-1.5 border-b border-neutral-100 bg-white px-2.5 py-2.5 sm:gap-3 sm:px-5 sm:py-3.5">
        <button onClick={onBack} className="rounded-lg p-1.5 hover:bg-soft lg:hidden" aria-label="Back to conversations"><ArrowLeft className="h-5 w-5" /></button>
        {isProject ? <span className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-neutral-200"><Layers className="h-6 w-6" /></span>
          : <Avatar name={title} path={conv.other_avatar} size={40} />}
        <div className="min-w-0 flex-1">
          {conv.other_username && !isProject ? <Link to={`/u/${conv.other_username}`} className="block truncate text-base font-extrabold tracking-tight hover:underline sm:text-xl">{title}</Link>
            : <p className="truncate text-base font-extrabold tracking-tight sm:text-xl">{title}</p>}
          <p className="truncate text-xs text-neutral-600 sm:text-[15px]">
            {conv.kind === 'exchange' ? `Skill Exchange • ${conv.offered_skill ?? '—'} ↔ ${conv.requested_skill ?? '—'}` : conv.kind === 'project' ? 'Project team chat' : 'Connected'}
          </p>
        </div>
        {!isProject && conv.other_id && conv.can_message && (
          <Button
            size="sm"
            aria-label="Start voice call"
            className="h-9 w-9 shrink-0 !px-0 sm:h-10 sm:w-auto sm:!px-3"
            variant="secondary"
            icon={<Phone className="h-4 w-4" />}
            onClick={async () => {
              try {
                const callId = await createVoiceCall(conv.id);
                toast('Calling...');
                navigate(`/messages?c=${conv.id}&call=${callId}`);
              } catch (e) {
                toast(toMessage(e), 'error');
              }
            }}
          >
            <span className="hidden sm:inline">Call</span>
          </Button>
        )}
        {!isProject && conv.other_id && conv.can_message && (
          <Button
            size="sm"
            aria-label="Start video call"
            className="h-9 w-9 shrink-0 !px-0 sm:h-10 sm:w-auto sm:!px-3"
            variant="secondary"
            icon={<Video className="h-4 w-4" />}
            onClick={async () => {
              try {
                const callId = await createVideoCall(conv.id);
                toast('Starting video call...');
                navigate(`/messages?c=${conv.id}&videoCall=${callId}`);
              } catch (e) {
                toast(toMessage(e), 'error');
              }
            }}
          >
            <span className="hidden sm:inline">Video Call</span>
          </Button>
        )}
        {!isProject && conv.other_id && (
          <Menu label="Conversation actions" trigger={<MoreHorizontal className="h-5 w-5" />} items={[
            ...(conv.kind === 'exchange' ? [{ label: 'Skill exchange status', icon: <ArrowLeftRight className="h-4 w-4" />, onClick: () => setExchangeOpen(true) }] : []),
            ...(conv.other_username ? [{ label: 'View profile', icon: <User className="h-4 w-4" />, onClick: () => navigate(`/u/${conv.other_username}`) }] : []),
            { label: 'Report', icon: <Flag className="h-4 w-4" />, onClick: () => setReport(true) },
            { label: 'Block', icon: <Ban className="h-4 w-4" />, onClick: () => setBlockOpen(true), danger: true },
          ]} />
        )}
      </header>

      {!isOnline && <div role="status" className="shrink-0 border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-xs font-medium text-amber-900">You’re offline. Messages may not update until your connection returns.</div>}

      {conv.kind === 'exchange' && (
        <ExchangeCompletionPanel open={exchangeOpen} onClose={() => setExchangeOpen(false)} conversationId={conv.id} partnerName={conv.other_name?.split(' ')[0] || 'your partner'} partnerUsername={conv.other_username} />
      )}

      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto bg-[#fafafa] px-3 py-3 sm:px-6 sm:py-4" aria-live="polite">
        {error ? <ErrorBox message={error} />
          : messages === null ? <div className="flex justify-center py-10"><Spinner /></div>
          : (messages.length === 0 && calls.length === 0 && videoCalls.length === 0) ? <p className="py-10 text-center text-sm text-mute">No messages yet. Start the conversation.</p>
          : (<>
            {hasMore && <div className="mb-3 text-center"><Button size="sm" variant="secondary" loading={loadingOlder} onClick={loadOlder}>Load earlier messages</Button></div>}
            {grouped.map((g) => (
              <div key={g.day}>
                <div className="my-4 flex items-center gap-3"><span className="h-px flex-1 bg-line" /><span className="rounded-lg border border-line bg-soft px-3 py-1 text-sm font-medium">{g.day}</span><span className="h-px flex-1 bg-line" /></div>
                {g.items.map((event) => {
                  if (event.type !== 'message') {
                    const call = event.call;
                    const outgoing = call.caller_id === user.id;
                    const isVideoCall = event.type === 'videoCall';
                    const callLabel = isVideoCall ? 'Video call' : 'Voice call';
                    const status = call.status === 'ended' ? callLabel :
                      call.status === 'missed' ? `Missed ${callLabel.toLowerCase()}` :
                      call.status === 'rejected' ? `Declined ${callLabel.toLowerCase()}` :
                      call.status === 'cancelled' ? `Cancelled ${callLabel.toLowerCase()}` :
                      call.status === 'failed' ? `Failed ${callLabel.toLowerCase()}` :
                      call.status === 'ringing' ? `${outgoing ? 'Outgoing' : 'Incoming'} ${callLabel.toLowerCase()}` :
                      call.status === 'accepted' ? `${callLabel} in progress` : callLabel;
                    /* Voice and video calls share the same timeline card. */
                    const Icon = isVideoCall ? Video : Phone;
                    const duration = call.duration_seconds;
                    const durationText = duration == null ? null :
                      `${Math.floor(duration / 60)}m ${duration % 60}s`;
                    return (
                      <div key={`${isVideoCall ? 'video' : 'voice'}-call-${call.id}`} className={`mb-3 flex gap-3 ${outgoing ? 'justify-end' : 'justify-start'}`}>
                        {!outgoing && <Avatar name={title} path={conv.other_avatar} size={40} />}
                        <div className={`flex max-w-[88%] flex-col ${outgoing ? 'items-end' : 'items-start'}`}>
                          <div className={`flex items-center gap-3 rounded-2xl px-4 py-3 ${outgoing ? 'bg-ink text-white' : 'border border-line bg-soft text-ink'}`}>
                            <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${outgoing ? 'bg-white/15' : 'bg-white'}`}>
                              <Icon className={`h-5 w-5 ${['missed', 'failed', 'rejected'].includes(call.status) ? 'text-red-500' : outgoing ? 'text-white' : 'text-neutral-700'}`} />
                            </span>
                            <div className="min-w-0">
                              <p className="text-sm font-semibold">{outgoing ? 'You' : title} · {status}</p>
                              <div className={`flex flex-wrap items-center gap-x-2 text-xs ${outgoing ? 'text-neutral-300' : 'text-neutral-600'}`}>
                                <time dateTime={call.created_at}>{clockTime(call.created_at)}</time>
                                {durationText && <span>· {durationText}</span>}
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  }

                  const m = event.message;
                  const mine = m.sender_id === user.id;
                  const senderName = m.sender_id ? (isProject ? senders[m.sender_id]?.full_name || senders[m.sender_id]?.username : title) : 'Deleted user';
                  return (
                    <div key={m.id} className={`mb-3 flex gap-3 ${mine ? 'justify-end' : ''}`}>
                      {!mine && <Avatar name={senderName ?? '?'} path={isProject ? senders[m.sender_id ?? '']?.avatar_path : conv.other_avatar} size={44} />}
                      <div className={`max-w-[88%] sm:max-w-[78%] ${mine ? 'items-end text-right' : ''} flex flex-col`}>
                        {!mine && isProject && <span className="mb-0.5 text-xs font-semibold text-mute">{senderName}</span>}
                        {m.body !== '[Attachment]' && (
                          <p className={`whitespace-pre-wrap break-words rounded-[20px] px-3.5 py-2.5 text-left text-[15px] leading-relaxed shadow-[0_1px_2px_rgba(0,0,0,0.04)] sm:px-4 sm:text-[15px] ${mine ? 'rounded-br-md bg-ink text-white' : 'rounded-bl-md border border-neutral-100 bg-white text-ink'}`}>{m.body}</p>
                        )}
                        {(attachments[m.id] ?? []).map((attachment) => (
                          <div key={attachment.id} className={`mt-1 w-full max-w-sm overflow-hidden rounded-xl border border-line ${mine ? 'bg-soft' : 'bg-white'}`}>
                            {attachment.mime_type.startsWith('image/') && previewUrls[attachment.id] && (
                              <a href={previewUrls[attachment.id]} target="_blank" rel="noreferrer" className="block bg-neutral-100">
                                <img
                                  src={previewUrls[attachment.id]}
                                  alt={attachment.file_name}
                                  loading="lazy"
                                  className="max-h-64 w-full object-contain"
                                />
                              </a>
                            )}
                            {attachment.mime_type === 'application/pdf' && previewUrls[attachment.id] && (
                              <iframe
                                src={previewUrls[attachment.id]}
                                title={attachment.file_name}
                                className="h-64 w-full bg-neutral-100"
                              />
                            )}
                            <div className="flex min-w-0 items-center gap-3 p-3">
                              <FileText className="h-6 w-6 shrink-0 text-neutral-600" />
                              <div className="min-w-0 flex-1">
                                <p className="break-all text-sm font-semibold text-ink">{attachment.file_name}</p>
                                <p className="text-xs text-neutral-600">
                                  {attachment.mime_type === 'application/pdf' ? 'PDF' : attachment.mime_type.startsWith('image/') ? 'Image' : 'File'}
                                  {' · '}{(attachment.file_size / 1024 / 1024).toFixed(2)} MB
                                </p>
                              </div>
                            <button
                              type="button"
                              aria-label={`Download ${attachment.file_name}`}
                              title="Download file"
                              className="rounded-lg p-2 hover:bg-neutral-200"
                              onClick={async () => {
                                try {
                                  const blob = await downloadChatAttachment(attachment);
                                  const url = URL.createObjectURL(blob);
                                  const link = document.createElement('a');
                                  link.href = url;
                                  link.download = attachment.file_name;
                                  document.body.appendChild(link);
                                  link.click();
                                  link.remove();
                                  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
                                } catch (error) {
                                  toast(toMessage(error), 'error');
                                }
                              }}
                            >
                              <Download className="h-4 w-4" />
                            </button>
                            </div>
                          </div>
                        ))}
                        <div className={`mt-1 flex items-center gap-1.5 text-xs text-neutral-500 ${mine ? 'flex-row-reverse' : ''}`}>
                          <time dateTime={m.created_at}>{clockTime(m.created_at)}</time>
                          {mine && latestOwnMessage?.id === m.id && <span className="inline-flex items-center gap-1 font-medium text-neutral-600">
                            <CheckCheck className={`h-3.5 w-3.5 ${readReceipt?.readCount ? 'text-emerald-600' : ''}`} />
                            {readReceipt?.readCount
                              ? isProject
                                ? readReceipt.readCount === readReceipt.memberCount ? 'Seen by everyone' : `Seen by ${readReceipt.readCount}`
                                : 'Seen'
                              : 'Sent'}
                          </span>}
                          {m.body !== '[Attachment]' && <Menu label="Message actions" trigger={<MoreHorizontal className="h-4 w-4" />} items={[
                            { label: 'Copy message', icon: <Copy className="h-4 w-4" />, onClick: async () => {
                              try { await navigator.clipboard.writeText(m.body); toast('Message copied'); }
                              catch { toast('Could not copy this message.', 'error'); }
                            } },
                          ]} />}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ))}
          </>)}
        <div ref={bottom} />
      </div>

      {conv.can_message ? (
        <form onSubmit={send} className="border-t border-neutral-100 bg-white px-3 py-3 sm:px-5 sm:py-4">
          {selectedFile && (
            <div className="mb-2 flex items-center gap-2 rounded-lg bg-soft px-3 py-2 text-sm">
              <FileText className="h-4 w-4 shrink-0" />
              <span className="min-w-0 flex-1 truncate">{selectedFile.name}</span>
              <span className="shrink-0 text-xs text-neutral-600">{(selectedFile.size / 1024 / 1024).toFixed(2)} MB</span>
              <button type="button" onClick={() => setSelectedFile(null)} aria-label="Remove selected file" className="rounded p-1 hover:bg-neutral-200"><X className="h-4 w-4" /></button>
            </div>
          )}
          <div className="flex items-end gap-2 sm:gap-3">
            <label className="inline-flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-neutral-300 hover:bg-soft sm:h-[52px] sm:w-[52px]" title="Attach a file">
              <Paperclip className="h-5 w-5" />
              <input
                type="file"
                className="sr-only"
                disabled={sending}
                onChange={(event) => {
                  const file = event.target.files?.[0] ?? null;
                  if (file && file.size > 20 * 1024 * 1024) {
                    toast('File exceeds the 20 MB limit.', 'error');
                    event.target.value = '';
                    return;
                  }
                  setSelectedFile(file);
                  event.target.value = '';
                }}
              />
            </label>
            <label htmlFor="composer" className="sr-only">Type a message</label>
            <textarea id="composer" value={text} onChange={(e) => setText(e.target.value)} rows={1} maxLength={4000} placeholder="Type a message..."
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send(e); } }}
              className="max-h-32 min-h-[48px] min-w-0 flex-1 resize-none rounded-2xl border border-neutral-200 bg-neutral-50 px-3 py-3 text-[15px] transition focus:border-neutral-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-neutral-100 sm:min-h-[52px] sm:px-4 sm:py-3.5" />
            <button type="submit" disabled={(!text.trim() && !selectedFile) || sending} aria-label="Send message"
              className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-ink text-white shadow-sm transition hover:bg-neutral-800 disabled:opacity-40 sm:h-[52px] sm:w-[52px]">
              {sending ? <Spinner className="h-5 w-5 text-white" /> : <SendHorizontal className="h-5 w-5" />}
            </button>
          </div>
        </form>
      ) : (
        <p className="border-t border-line px-6 py-4 text-center text-sm text-mute">You can't send messages in this conversation (one of you has blocked the other).</p>
      )}

      <ReportModal target={report && conv.other_id ? { id: conv.other_id, name: title } : null} onClose={() => setReport(false)} />
      <ConfirmDialog open={blockOpen} onClose={() => setBlockOpen(false)} loading={blocking} danger confirmLabel="Block"
        title={`Block ${title}?`} text="They won't be able to message you or send requests, and this conversation will be hidden. You can unblock in Settings."
        onConfirm={async () => {
          if (!conv.other_id) return; setBlocking(true);
          try { await blockUser(conv.other_id); toast(`${title} blocked`); setBlockOpen(false); onBack(); await onChanged(); }
          catch (e) { toast(toMessage(e), 'error'); } finally { setBlocking(false); }
        }} />
    </div>
  );
}

function ExchangeCompletionPanel({ open, onClose, conversationId, partnerName, partnerUsername }: { open: boolean; onClose: () => void; conversationId: string; partnerName: string; partnerUsername: string | null }) {
  const toast = useToast();
  const [status, setStatus] = useState<SkillExchangeStatus | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    try { setStatus(await getSkillExchangeStatus(conversationId)); }
    catch (error) { toast(toMessage(error), 'error'); }
  }, [conversationId, toast]);

  useEffect(() => {
    if (!open) return;
    void refresh();
    const timer = window.setInterval(() => void refresh(), 15000);
    return () => window.clearInterval(timer);
  }, [open, refresh]);

  const confirm = async () => {
    if (!status) return;
    setBusy(true);
    try {
      const verifiedAt = await confirmSkillExchange(status.request_id);
      setStatus((current) => current ? {
        ...current,
        my_confirmed: true,
        partner_confirmed: verifiedAt ? true : current.partner_confirmed,
        verified_completed_at: verifiedAt ?? current.verified_completed_at,
      } : current);
      toast(verifiedAt ? 'Exchange verified complete.' : 'Confirmed. Waiting for your partner.');
      void refresh();
    } catch (error) { toast(toMessage(error), 'error'); }
    finally { setBusy(false); }
  };

  return (
    <Modal open={open} onClose={onClose} title="Skill exchange" width="max-w-md">
      <div className="rounded-xl border border-line bg-soft p-4">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" strokeWidth={1.8} />
          <div className="min-w-0">
            <p className="font-semibold">{!status ? 'Loading status…' : status.verified_completed_at ? 'Verified complete' : status.my_confirmed ? `Waiting for ${partnerName}` : status.partner_confirmed ? `${partnerName} confirmed` : 'Accepted'}</p>
            <p className="mt-1 text-sm text-mute">{status?.verified_completed_at ? 'Both people confirmed the exchange. Ratings are on each person’s profile.' : status?.my_confirmed ? 'You confirmed completion. Your partner still needs to confirm.' : status?.partner_confirmed ? `${partnerName} confirmed completion. Confirm when your exchange is finished.` : `When your exchange is finished, confirm it here with ${partnerName}.`}</p>
          </div>
        </div>
        {!status?.verified_completed_at && <p className="mt-3 text-xs text-mute">Ratings and verified skill badges unlock after both people confirm.</p>}
        {status?.verified_completed_at && partnerUsername && <Link to={`/u/${partnerUsername}`} onClick={onClose} className="mt-3 inline-flex text-sm font-semibold underline underline-offset-2">Open {partnerName}’s profile to rate</Link>}
      </div>
      {status && !status.verified_completed_at && !status.my_confirmed && <div className="mt-4 flex justify-end"><Button loading={busy} onClick={() => void confirm()}>Confirm exchange complete</Button></div>}
    </Modal>
  );
}
