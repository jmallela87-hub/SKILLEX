import { useEffect, useRef, useState, type ReactNode } from 'react';

export interface MenuItem { label: string; icon?: ReactNode; onClick: () => void; danger?: boolean }

export function Menu({ trigger, items, align = 'right', label }: { trigger: ReactNode; items: MenuItem[]; align?: 'left' | 'right'; label: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', close); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); };
  }, [open]);
  return (
    <div className="relative" ref={ref}>
      <button type="button" aria-haspopup="menu" aria-expanded={open} aria-label={label} onClick={() => setOpen((o) => !o)}
        className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-neutral-300 bg-white text-neutral-900 hover:border-ink">
        {trigger}
      </button>
      {open && (
        <div role="menu" className={`absolute z-30 mt-2 min-w-[190px] overflow-hidden rounded-xl border border-line bg-white py-1 text-neutral-900 shadow-pop ${align === 'right' ? 'right-0' : 'left-0'}`}>
          {items.map((it) => (
            <button key={it.label} role="menuitem" onClick={() => { setOpen(false); it.onClick(); }}
              className={`flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-sm font-medium text-neutral-900 hover:bg-soft ${it.danger ? '!text-red-600' : ''}`}>
              {it.icon}{it.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
