import { useState, type FormEvent } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Select, Textarea } from '@/components/ui/Field';
import { Button } from '@/components/ui/Button';
import { useMe } from '@/hooks/useAuth';
import { useToast } from '@/components/ui/Toast';
import { reportUser } from '@/services/social';
import { toMessage } from '@/lib/errors';
import { REPORT_REASONS } from '@/lib/options';
import type { ReportReason } from '@/types';

export function ReportModal({ target, onClose }: { target: { id: string; name: string } | null; onClose: () => void }) {
  const { user } = useMe();
  const toast = useToast();
  const [reason, setReason] = useState<ReportReason>('spam');
  const [details, setDetails] = useState('');
  const [loading, setLoading] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault(); if (!target) return;
    if (details.length > 1000) { toast('Details must be at most 1000 characters.', 'error'); return; }
    setLoading(true);
    try { await reportUser(user.id, target.id, reason, details); toast('Report submitted. Thank you.'); setDetails(''); onClose(); }
    catch (e) { toast(toMessage(e), 'error'); } finally { setLoading(false); }
  };
  return (
    <Modal open={!!target} onClose={onClose} title={`Report ${target?.name ?? ''}`}>
      <form onSubmit={submit} className="space-y-4">
        <Select label="Reason" value={reason} onChange={(e) => setReason(e.target.value as ReportReason)}>
          {Object.entries(REPORT_REASONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
        <Textarea label="Details (optional)" value={details} onChange={(e) => setDetails(e.target.value)} maxChars={1000} />
        <Button type="submit" full loading={loading}>Submit Report</Button>
        <p className="text-center text-xs text-mute">Reports are private and reviewed by the SKILLEX team. You can also block this person.</p>
      </form>
    </Modal>
  );
}
