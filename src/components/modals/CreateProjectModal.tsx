import { useState, type FormEvent } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Input, Textarea } from '@/components/ui/Field';
import { Button } from '@/components/ui/Button';
import { SkillInput } from '@/components/ui/SkillInput';
import { useToast } from '@/components/ui/Toast';
import { createProject } from '@/services/projects';
import { toMessage } from '@/lib/errors';

export function CreateProjectModal({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone?: () => void }) {
  const toast = useToast();
  const [f, setF] = useState({ title: '', description: '', team: '4', skills: [] as string[] });
  const [errs, setErrs] = useState<Record<string, string | undefined>>({});
  const [loading, setLoading] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const n = Number(f.team);
    const er = {
      title: f.title.trim().length < 3 ? 'Title must be at least 3 characters.' : f.title.trim().length > 100 ? 'Max 100 characters.' : undefined,
      description: f.description.length > 2000 ? 'Max 2000 characters.' : undefined,
      team: !Number.isInteger(n) || n < 2 || n > 50 ? 'Team size must be 2–50.' : undefined,
      skills: f.skills.length ? undefined : 'Add at least one skill needed.',
    };
    setErrs(er); if (Object.values(er).some(Boolean)) return;
    setLoading(true);
    try {
      await createProject(f.title.trim(), f.description.trim(), n, f.skills);
      toast('Project created — a project chat is ready in Messages');
      setF({ title: '', description: '', team: '4', skills: [] }); onDone?.(); onClose();
    } catch (e) { toast(toMessage(e), 'error'); } finally { setLoading(false); }
  };
  return (
    <Modal open={open} onClose={onClose} title="Create a Project">
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Input label="Project title" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} error={errs.title} maxLength={100} placeholder="e.g. Student Portal" />
        <Textarea label="Description" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} error={errs.description} maxChars={2000} placeholder="What are you building and who do you need?" />
        <Input label="Team size (including you)" type="number" min={2} max={50} value={f.team} onChange={(e) => setF({ ...f, team: e.target.value })} error={errs.team} />
        <SkillInput label="Skills needed" value={f.skills} onChange={(v) => setF({ ...f, skills: v })} max={10} error={errs.skills} />
        <Button type="submit" full loading={loading}>Create Project</Button>
      </form>
    </Modal>
  );
}
