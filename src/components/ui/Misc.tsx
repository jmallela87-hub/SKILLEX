import type { ReactNode } from 'react';
import { Loader2, type LucideIcon } from 'lucide-react';
import { avatarUrl } from '@/services/storage';
import { initials } from '@/lib/format';

export function Spinner({ className = 'h-5 w-5' }: { className?: string }) {
  return <Loader2 className={`animate-spin text-neutral-500 ${className}`} aria-label="Loading" />;
}

export function PageLoader({ label = 'Loading…' }: { label?: string }) {
  return <div className="flex min-h-[40vh] items-center justify-center gap-2 text-sm text-mute"><Spinner /> {label}</div>;
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl border border-line bg-white ${className}`}>{children}</div>;
}

export function Chip({ children, active, onClick, onRemove, size = 'md' }: {
  children: ReactNode; active?: boolean; onClick?: () => void; onRemove?: () => void; size?: 'sm' | 'md';
}) {
  const cls = `inline-flex items-center gap-1.5 rounded-full border font-medium transition-colors ${size === 'sm' ? 'px-3 py-1 text-[13px]' : 'px-4 py-1.5 text-sm'} ${active ? 'border-ink bg-ink text-white' : 'border-neutral-300 bg-white text-ink'}`;
  const inner = (<>{children}{onRemove && (
    <span role="button" tabIndex={0} aria-label="Remove" onClick={(e) => { e.stopPropagation(); onRemove(); }}
      onKeyDown={(e) => { if (e.key === 'Enter') onRemove(); }} className="-mr-1 rounded-full px-1 leading-none hover:bg-black/10">×</span>
  )}</>);
  return onClick ? <button type="button" onClick={onClick} className={`${cls} hover:border-ink`}>{inner}</button> : <span className={cls}>{inner}</span>;
}

export function Avatar({ name, path, size = 44, dark = false }: { name?: string | null; path?: string | null; size?: number; dark?: boolean }) {
  const url = avatarUrl(path);
  const style = { width: size, height: size, fontSize: Math.round(size * 0.4) };
  if (url) return (
    <span
      style={{ width: size, height: size }}
      className="block aspect-square shrink-0 overflow-hidden rounded-full border border-line"
    >
      <img
        src={url}
        alt={name ?? 'Avatar'}
        width={size}
        height={size}
        className="block h-full w-full rounded-full object-cover object-center"
      />
    </span>
  );
  return (
    <span style={style} aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold ${dark ? 'bg-ink text-white' : 'bg-neutral-200 text-ink'}`}>
      {initials(name)}
    </span>
  );
}

export function EmptyState({ icon: Icon, title, text, action }: { icon: LucideIcon; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-neutral-300 px-6 py-12 text-center">
      <span className="mb-3 inline-flex h-12 w-12 items-center justify-center rounded-xl border border-line"><Icon className="h-6 w-6" /></span>
      <p className="font-semibold">{title}</p>
      {text && <p className="mt-1 max-w-sm text-sm text-mute">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
      <span>{message}</span>
      {onRetry && <button onClick={onRetry} className="font-semibold underline">Retry</button>}
    </div>
  );
}

export function Badge({ count }: { count: number }) {
  if (!count) return null;
  return <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-ink px-1.5 text-[11px] font-bold text-white">{count > 99 ? '99+' : count}</span>;
}

export function Toggle({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${checked ? 'bg-ink' : 'bg-neutral-300'}`}>
      <span className={`inline-block h-6 w-6 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-7' : 'translate-x-1'}`} />
    </button>
  );
}

export function Pagination({ page, total, pageSize, onPage }: { page: number; total: number; pageSize: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  return (
    <nav className="mt-6 flex items-center justify-between text-sm" aria-label="Pagination">
      <span className="text-mute">Page {page + 1} of {pages}</span>
      <div className="flex gap-2">
        <button disabled={page === 0} onClick={() => onPage(page - 1)} className="h-9 rounded-lg border border-neutral-300 px-3 font-medium disabled:opacity-40">Previous</button>
        <button disabled={page >= pages - 1} onClick={() => onPage(page + 1)} className="h-9 rounded-lg border border-neutral-300 px-3 font-medium disabled:opacity-40">Next</button>
      </div>
    </nav>
  );
}
