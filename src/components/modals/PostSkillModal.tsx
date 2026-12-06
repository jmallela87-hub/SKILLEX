import { useState, type FormEvent } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Input, Textarea } from '@/components/ui/Field';
import { Button } from '@/components/ui/Button';
import { SkillInput } from '@/components/ui/SkillInput';
import { useMe } from '@/hooks/useAuth';
import { useToast } from '@/components/ui/Toast';
import { createSkillNeed, createSkillOffer } from '@/services/posts';
import { toMessage } from '@/lib/errors';

export function PostSkillModal({ kind, open, onClose, onDone }: { kind: 'need' | 'offer'; open: boolean; onClose: () => void; onDone?: () => void }) {
  const { user } = useMe();
  const toast = useToast();
  const [skills, setSkills] = useState<string[]>([]);
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [errs, setErrs] = useState<Record<string, string | undefined>>({});
  const [loading, setLoading] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const er = {
      skill: skills.length === 1 ? undefined : 'Pick exactly one skill.',
      title: title.trim().length < 3 ? 'Title must be at least 3 characters.' : title.trim().length > 100 ? 'Max 100 characters.' : undefined,
      desc: desc.length > 1000 ? 'Max 1000 characters.' : undefined,
    };
    setErrs(er); if (Object.values(er).some(Boolean)) return;
    setLoading(true);
    try {
      await (kind === 'need' ? createSkillNeed : createSkillOffer)(user.id, { skillName: skills[0], title, description: desc });
      toast(kind === 'need' ? 'Skill need posted' : 'Skill offer posted');
      setSkills([]); setTitle(''); setDesc(''); onDone?.(); onClose();
    } catch (e) { toast(toMessage(e), 'error'); } finally { setLoading(false); }
  };

  return (
    <Modal open={open} onClose={onClose} title={kind === 'need' ? 'Post a Skill Need' : 'Offer a Skill'}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <SkillInput label={kind === 'need' ? 'Skill you need' : 'Skill you can offer'} value={skills} onChange={(v) => setSkills(v.slice(-1))} max={1} error={errs.skill} />
        <Input label="Title" value={title} onChange={(e) => setTitle(e.target.value)} error={errs.title} maxLength={100}
          placeholder={kind === 'need' ? 'e.g. Need help understanding React hooks' : 'e.g. I can teach Figma basics'} />
        <Textarea label="Details" value={desc} onChange={(e) => setDesc(e.target.value)} error={errs.desc} maxChars={1000} placeholder="What, when and how — keep it specific." />
        <Button type="submit" full loading={loading}>{kind === 'need' ? 'Post Need' : 'Post Offer'}</Button>
      </form>
    </Modal>
  );
}
