import { forwardRef, useId, useState, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { Eye, EyeOff } from 'lucide-react';

const base = 'w-full rounded-xl border bg-white px-4 text-[15px] text-ink placeholder:text-neutral-400 transition-colors focus:outline-none focus:border-ink focus:ring-1 focus:ring-ink disabled:bg-soft disabled:text-mute';

interface Wrap { label?: string; error?: string; hint?: string; icon?: ReactNode }

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & Wrap>(function Input(
  { label, error, hint, icon, className = '', id, type, ...rest }, ref) {
  const auto = useId(); const fid = id ?? auto;
  const [show, setShow] = useState(false);
  const isPw = type === 'password';
  return (
    <div className={className}>
      {label && <label htmlFor={fid} className="mb-1.5 block text-sm font-semibold text-ink">{label}</label>}
      <div className="relative">
        {icon && <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-500">{icon}</span>}
        <input ref={ref} id={fid} type={isPw && show ? 'text' : type}
          aria-invalid={!!error} aria-describedby={error ? `${fid}-err` : hint ? `${fid}-hint` : undefined}
          className={`${base} h-12 ${icon ? 'pl-10' : ''} ${isPw ? 'pr-11' : ''} ${error ? 'border-red-500' : 'border-neutral-300'}`} {...rest} />
        {isPw && (
          <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'}
            className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-neutral-600 hover:text-ink">
            {show ? <Eye className="h-5 w-5" /> : <EyeOff className="h-5 w-5" />}
          </button>
        )}
      </div>
      {error ? <p id={`${fid}-err`} className="mt-1 text-xs font-medium text-red-600">{error}</p>
        : hint ? <p id={`${fid}-hint`} className="mt-1 text-xs text-mute">{hint}</p> : null}
    </div>
  );
});

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement> & Wrap & { maxChars?: number }>(function Textarea(
  { label, error, hint, className = '', id, maxChars, value, ...rest }, ref) {
  const auto = useId(); const fid = id ?? auto;
  const len = typeof value === 'string' ? value.length : 0;
  return (
    <div className={className}>
      {label && <label htmlFor={fid} className="mb-1.5 block text-sm font-semibold text-ink">{label}</label>}
      <textarea ref={ref} id={fid} value={value} aria-invalid={!!error}
        className={`${base} min-h-[96px] py-3 ${error ? 'border-red-500' : 'border-neutral-300'}`} {...rest} />
      <div className="mt-1 flex justify-between gap-2">
        {error ? <p className="text-xs font-medium text-red-600">{error}</p> : <p className="text-xs text-mute">{hint}</p>}
        {maxChars && <span className={`text-xs ${len > maxChars ? 'text-red-600' : 'text-mute'}`}>{len}/{maxChars}</span>}
      </div>
    </div>
  );
});

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement> & Wrap>(function Select(
  { label, error, className = '', id, children, icon, ...rest }, ref) {
  const auto = useId(); const fid = id ?? auto;
  return (
    <div className={className}>
      {label && <label htmlFor={fid} className="mb-1.5 block text-sm font-semibold text-ink">{label}</label>}
      <div className="relative">
        {icon && <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-500">{icon}</span>}
        <select ref={ref} id={fid} className={`${base} h-12 appearance-none pr-10 ${icon ? 'pl-10' : ''} ${error ? 'border-red-500' : 'border-neutral-300'}`} {...rest}>{children}</select>
        <svg className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m6 9 6 6 6-6" /></svg>
      </div>
      {error && <p className="mt-1 text-xs font-medium text-red-600">{error}</p>}
    </div>
  );
});
