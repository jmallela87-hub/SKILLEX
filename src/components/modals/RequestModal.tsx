import { useEffect, useState, type FormEvent } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Select, Textarea } from '@/components/ui/Field';
import { Button } from '@/components/ui/Button';
import { Spinner } from '@/components/ui/Misc';
import { useMe } from '@/hooks/useAuth';
import { useToast } from '@/components/ui/Toast';
import { getUserSkills, sendConnectRequest, sendExchangeRequest } from '@/services/requests';
import { toMessage } from '@/lib/errors';

export interface RequestTarget { id: string; name: string; kind: 'exchange' | 'connect' }

export function RequestModal({ target, onClose, onSent }: { target: RequestTarget | null; onClose: () => void; onSent?: () => void }) {
  const { profile } = useMe();
  const toast = useToast();
  const [theirSkills, setTheirSkills] = useState<{ id: string; name: string }[] | null>(null);
  const [offered, setOffered] = useState('');
  const [requested, setRequested] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    setErr(null); setMessage(''); setOffered(profile.skills[0]?.id ?? ''); setRequested(''); setTheirSkills(null);
    if (target?.kind === 'exchange') getUserSkills(target.id).then((s) => { setTheirSkills(s); setRequested(s[0]?.id ?? ''); }).catch((e) => setErr(toMessage(e)));
  }, [target, profile.skills]);

  const submit = async (e: FormEvent) => {
    e.preventDefault(); if (!target) return;
    if (message.length > 500) { setErr('Message must be at most 500 characters.'); return; }
    if (target.kind === 'exchange' && (!offered || !requested)) { setErr('Choose a skill to offer and a skill to learn.'); return; }
    setLoading(true); setErr(null);
    try {
      if (target.kind === 'exchange') await sendExchangeRequest(target.id, offered, requested, message.trim());
      else await sendConnectRequest(target.id, message.trim());
      toast(`Request sent to ${target.name}`); onSent?.(); onClose();
    } catch (e) { setErr(toMessage(e)); } finally { setLoading(false); }
  };

  return (
    <Modal open={!!target} onClose={onClose} title={target?.kind === 'exchange' ? `Skill Exchange with ${target?.name}` : `Connect with ${target?.name}`}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        {target?.kind === 'exchange' && (theirSkills === null && !err ? <div className="flex justify-center py-4"><Spinner /></div> : (<>
          {profile.skills.length === 0 ? <p className="text-sm text-red-600">Add skills to your profile first — you need something to offer.</p> : (
            <Select label="I can teach" value={offered} onChange={(e) => setOffered(e.target.value)}>
              {profile.skills.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </Select>)}
          {theirSkills && theirSkills.length === 0 ? <p className="text-sm text-mute">{target.name} hasn't listed skills to teach yet. Send a connect request instead.</p> : (
            <Select label={`I want to learn (from ${target.name})`} value={requested} onChange={(e) => setRequested(e.target.value)}>
              {(theirSkills ?? []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </Select>)}
        </>))}
        <Textarea label="Message (optional)" value={message} onChange={(e) => setMessage(e.target.value)} maxChars={500} placeholder="Introduce yourself and suggest how you'd like to work together." />
        {err && <p role="alert" className="text-sm text-red-600">{err}</p>}
        <Button type="submit" full loading={loading} disabled={target?.kind === 'exchange' && (!offered || !requested)}>Send Request</Button>
        <p className="text-center text-xs text-mute">You can message each other once they accept.</p>
      </form>
    </Modal>
  );
}
