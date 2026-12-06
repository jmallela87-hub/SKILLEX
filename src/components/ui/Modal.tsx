import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { Button } from './Button';

export function Modal({ open, onClose, title, children, width = 'max-w-lg', hideClose, contentClassName = '' }: {
  open: boolean; onClose: () => void; title?: string; children: ReactNode; width?: string; hideClose?: boolean; contentClassName?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    setTimeout(() => ref.current?.querySelector<HTMLElement>('input,textarea,select,button:not([data-close])')?.focus(), 30);
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; prev?.focus?.(); };
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={ref} role="dialog" aria-modal="true" aria-label={title}
        className={`relative max-h-[92vh] w-full overflow-y-auto rounded-t-2xl bg-white p-6 shadow-pop sm:rounded-2xl ${width} ${contentClassName}`}>
        {!hideClose && (
          <button data-close onClick={onClose} aria-label="Close" className="absolute right-4 top-4 rounded-lg p-1.5 hover:bg-soft"><X className="h-5 w-5" /></button>
        )}
        {title && <h2 className="mb-4 pr-8 text-xl font-bold tracking-tight">{title}</h2>}
        {children}
      </div>
    </div>, document.body);
}

export function ConfirmDialog({ open, onClose, onConfirm, title, text, confirmLabel, danger, loading, icon }: {
  open: boolean; onClose: () => void; onConfirm: () => void; title: string; text: string;
  confirmLabel: string; danger?: boolean; loading?: boolean; icon?: ReactNode;
}) {
  return (
    <Modal open={open} onClose={onClose} width="max-w-sm" hideClose>
      <div className="text-center">
        {icon && <div className="mb-3 flex justify-center">{icon}</div>}
        <h2 className="text-xl font-bold tracking-tight">{title}</h2>
        <p className="mt-2 text-[15px] text-mute">{text}</p>
        <div className="mt-6 flex flex-col gap-2.5">
          <Button full onClick={onConfirm} loading={loading} className={danger ? '!border-red-600 !bg-red-600 hover:!bg-red-700' : ''}>{confirmLabel}</Button>
          <Button full variant="secondary" onClick={onClose} disabled={loading}>Cancel</Button>
        </div>
      </div>
    </Modal>
  );
}
