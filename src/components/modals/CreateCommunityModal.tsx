import { useState, type FormEvent } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Input, Select, Textarea } from '@/components/ui/Field';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { createCommunity } from '@/services/communities';
import { toMessage } from '@/lib/errors';
import { COMMUNITY_CATEGORIES } from '@/lib/options';

export function CreateCommunityModal({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone?: () => void }) {
  const toast = useToast();
  const [f, setF] = useState({ name: '', description: '', category: 'Programming' });
  const [errs, setErrs] = useState<Record<string, string | undefined>>({});
  const [loading, setLoading] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const er = {
      name: f.name.trim().length < 3 ? 'Name must be at least 3 characters.' : f.name.trim().length > 60 ? 'Max 60 characters.' : undefined,
      description: f.description.length > 1000 ? 'Max 1000 characters.' : undefined,
    };
    setErrs(er); if (Object.values(er).some(Boolean)) return;
    setLoading(true);
    try { await createCommunity(f.name.trim(), f.description.trim(), f.category); toast('Community created'); setF({ name: '', description: '', category: 'Programming' }); onDone?.(); onClose(); }
    catch (e) { toast(toMessage(e), 'error'); } finally { setLoading(false); }
  };
  return (
    <Modal open={open} onClose={onClose} title="Create a Community">
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Input label="Name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} error={errs.name} maxLength={60} />
        <Select label="Category" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>
          {COMMUNITY_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
        </Select>
        <Textarea label="Description" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} error={errs.description} maxChars={1000} />
        <Button type="submit" full loading={loading}>Create Community</Button>
      </form>
    </Modal>
  );
}
