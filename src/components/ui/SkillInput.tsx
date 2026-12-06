import { useEffect, useMemo, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { listSkills } from '@/services/reference';
import { validateSkillName } from '@/lib/validation';
import { Chip } from './Misc';
import type { Skill } from '@/types';

/**
 * Pick skills by name. Suggests from the reference catalogue; free text creates a
 * new skill server-side (get_or_create_skill) when the form is saved.
 */
export function SkillInput({ value, onChange, placeholder = 'Type a skill and press Enter', max = 30, label, error }: {
  value: string[]; onChange: (v: string[]) => void; placeholder?: string; max?: number; label?: string; error?: string;
}) {
  const [all, setAll] = useState<Skill[]>([]);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [localErr, setLocalErr] = useState<string>();
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => { listSkills().then(setAll).catch(() => setAll([])); }, []);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close); return () => document.removeEventListener('mousedown', close);
  }, []);

  const lowerSel = useMemo(() => new Set(value.map((v) => v.toLowerCase())), [value]);
  const suggestions = useMemo(() => all.filter((s) => !lowerSel.has(s.name.toLowerCase())
    && (!q || s.name.toLowerCase().includes(q.toLowerCase()))).slice(0, 8), [all, q, lowerSel]);

  const add = (name: string) => {
    const n = name.trim().replace(/\s+/g, ' ');
    const err = validateSkillName(n); if (err) { setLocalErr(err); return; }
    if (lowerSel.has(n.toLowerCase())) { setQ(''); return; }
    if (value.length >= max) { setLocalErr(`You can add up to ${max}.`); return; }
    const canonical = all.find((s) => s.name.toLowerCase() === n.toLowerCase())?.name ?? n;
    onChange([...value, canonical]); setQ(''); setLocalErr(undefined); setOpen(false);
  };

  return (
    <div ref={box} className="relative">
      {label && <p className="mb-1.5 text-sm font-semibold">{label}</p>}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500" />
        <input value={q} placeholder={placeholder} onFocus={() => setOpen(true)}
          onChange={(e) => { setQ(e.target.value); setOpen(true); }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); if (q.trim()) add(q); }
            if (e.key === 'Backspace' && !q && value.length) onChange(value.slice(0, -1));
            if (e.key === 'Escape') setOpen(false);
          }}
          className={`h-12 w-full rounded-xl border bg-white pl-10 pr-4 text-[15px] focus:border-ink focus:outline-none focus:ring-1 focus:ring-ink ${error || localErr ? 'border-red-500' : 'border-neutral-300'}`} />
      </div>
      {open && (suggestions.length > 0 || q.trim()) && (
        // closes after each add so it never covers the form's buttons
        <div className="absolute z-20 mt-1 max-h-64 w-full overflow-y-auto rounded-xl border border-line bg-white py-1 shadow-pop">
          {suggestions.map((s) => (
            <button type="button" key={s.id} onClick={() => add(s.name)} className="flex w-full items-center justify-between px-4 py-2 text-left text-sm hover:bg-soft">
              <span className="font-medium">{s.name}</span><span className="text-xs text-mute">{s.category}</span>
            </button>
          ))}
          {q.trim() && !all.some((s) => s.name.toLowerCase() === q.trim().toLowerCase()) && (
            <button type="button" onClick={() => add(q)} className="w-full px-4 py-2 text-left text-sm hover:bg-soft">
              Add “<span className="font-semibold">{q.trim()}</span>”
            </button>
          )}
        </div>
      )}
      {(error || localErr) && <p className="mt-1 text-xs font-medium text-red-600">{error || localErr}</p>}
      {value.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {value.map((v) => <Chip key={v} size="sm" onRemove={() => onChange(value.filter((x) => x !== v))}>{v}</Chip>)}
        </div>
      )}
    </div>
  );
}
