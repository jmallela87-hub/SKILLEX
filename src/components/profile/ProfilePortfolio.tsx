import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ExternalLink, FolderKanban, Plus, Trash2 } from 'lucide-react';
import { useToast } from '@/components/ui/Toast';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Misc';
import { getPortfolioItems, createPortfolioItem, deletePortfolioItem, type PortfolioItem } from '@/services/portfolio';
import { toMessage } from '@/lib/errors';

export function ProfilePortfolio({ profileId, editable = false }: { profileId: string; editable?: boolean }) {
  const toast = useToast();
  const [items, setItems] = useState<PortfolioItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [skill, setSkill] = useState('');
  const [url, setUrl] = useState('');
  const [description, setDescription] = useState('');

  const reload = useCallback(async () => {
    try { setItems(await getPortfolioItems(profileId)); }
    catch (error) { toast(toMessage(error), 'error'); }
    finally { setLoading(false); }
  }, [profileId, toast]);

  useEffect(() => { void reload(); }, [reload]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      await createPortfolioItem({ user_id: profileId, title, skill_name: skill, project_url: url, description });
      setTitle(''); setSkill(''); setUrl(''); setDescription(''); setFormOpen(false);
      await reload();
      toast('Portfolio item added.');
    } catch (error) { toast(toMessage(error), 'error'); }
    finally { setSaving(false); }
  };

  const remove = async (id: string) => {
    try { await deletePortfolioItem(id); setItems((current) => current.filter((item) => item.id !== id)); toast('Portfolio item removed.'); }
    catch (error) { toast(toMessage(error), 'error'); }
  };

  if (!editable && !loading && items.length === 0) return null;

  return (
    <Card className="p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-neutral-100"><FolderKanban className="h-5 w-5" /></span>
          <div><p className="text-xs font-bold uppercase tracking-[0.16em] text-mute">Selected work</p><h2 className="mt-0.5 text-xl font-extrabold tracking-tight">Portfolio</h2></div>
        </div>
        {editable && <Button size="sm" variant="secondary" icon={<Plus className="h-4 w-4" />} onClick={() => setFormOpen((open) => !open)}>{formOpen ? 'Close' : 'Add work'}</Button>}
      </div>
      {formOpen && editable && <form onSubmit={(event) => void submit(event)} className="my-4 grid gap-3 rounded-2xl border border-line bg-soft p-4 sm:grid-cols-2">
        <label className="text-sm font-semibold">Project title<input required minLength={2} maxLength={100} value={title} onChange={(e) => setTitle(e.target.value)} className="mt-1 block h-11 w-full rounded-xl border border-neutral-300 bg-white px-3 font-normal" placeholder="What did you make?" /></label>
        <label className="text-sm font-semibold">Skill used<input maxLength={80} value={skill} onChange={(e) => setSkill(e.target.value)} className="mt-1 block h-11 w-full rounded-xl border border-neutral-300 bg-white px-3 font-normal" placeholder="e.g. 3D modeling" /></label>
        <label className="text-sm font-semibold sm:col-span-2">Work link<input required type="url" maxLength={2048} value={url} onChange={(e) => setUrl(e.target.value)} className="mt-1 block h-11 w-full rounded-xl border border-neutral-300 bg-white px-3 font-normal" placeholder="https://…" /></label>
        <label className="text-sm font-semibold sm:col-span-2">Description<textarea rows={3} maxLength={1000} value={description} onChange={(e) => setDescription(e.target.value)} className="mt-1 block w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 font-normal" placeholder="A little context about your work" /></label>
        <div className="sm:col-span-2 sm:justify-self-end"><Button type="submit" loading={saving}>Save portfolio item</Button></div>
      </form>}
      {loading ? <p className="py-5 text-sm text-mute">Loading portfolio…</p>
        : items.length === 0 ? <p className="py-5 text-sm text-mute">{editable ? 'Add a project or piece of work to show on your profile.' : 'No portfolio items yet.'}</p>
          : <div className="grid gap-3 pt-4 sm:grid-cols-2">
            {items.map((item) => <article key={item.id} className="min-w-0 rounded-2xl border border-line bg-white p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0"><h3 className="break-words font-bold">{item.title}</h3>{item.skill_name && <p className="mt-1 text-xs font-semibold uppercase tracking-wide text-mute">{item.skill_name}</p>}</div>
                {editable && <button type="button" aria-label={`Remove ${item.title}`} title="Remove from portfolio" onClick={() => void remove(item.id)} className="rounded-lg p-2 text-neutral-500 hover:bg-red-50 hover:text-red-700"><Trash2 className="h-4 w-4" /></button>}
              </div>
              {item.description && <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-neutral-700">{item.description}</p>}
              <a href={item.project_url} target="_blank" rel="noreferrer" className="mt-4 inline-flex max-w-full items-center gap-1.5 break-all text-sm font-semibold underline decoration-neutral-400 underline-offset-2 hover:text-neutral-600">
                View work <ExternalLink className="h-3.5 w-3.5 shrink-0" />
              </a>
            </article>)}
          </div>}
    </Card>
  );
}
