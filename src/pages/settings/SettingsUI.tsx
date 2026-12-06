import type { ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ChevronRight } from 'lucide-react';

export function SettingsHeader({ title, subtitle, back }: { title: string; subtitle: string; back?: string }) {
  const navigate = useNavigate();
  return (
    <div className="mb-7 flex items-start gap-3 sm:mb-9 sm:gap-4">
      {back && <button onClick={() => navigate(back)} aria-label="Back" className="mt-1 rounded-xl border border-line bg-white p-2 transition hover:bg-soft"><ArrowLeft className="h-5 w-5" /></button>}
      <div><p className="mb-1 text-xs font-bold uppercase tracking-[0.18em] text-neutral-500">Your workspace</p><h1 className="text-[32px] font-extrabold leading-tight tracking-tight sm:text-[38px]">{title}</h1><p className="mt-1 text-[15px] text-neutral-600 sm:text-base">{subtitle}</p></div>
    </div>
  );
}

export function SettingsRow({ icon, title, text, to, onClick, right, danger }: {
  icon: ReactNode; title: string; text: string; to?: string; onClick?: () => void; right?: ReactNode; danger?: boolean;
}) {
  const inner = (<>
    <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-soft ${danger ? 'text-red-600' : 'text-neutral-800'} [&>svg]:h-5 [&>svg]:w-5`}>{icon}</span>
    <span className="min-w-0 flex-1"><span className={`block text-[16px] font-bold tracking-tight ${danger ? 'text-red-600' : ''}`}>{title}</span><span className="mt-0.5 block text-[13px] leading-5 text-neutral-600 sm:text-sm">{text}</span></span>
    {right}
    {(to || onClick) && <ChevronRight className="h-5 w-5 shrink-0 text-neutral-400 transition group-hover:translate-x-0.5 group-hover:text-neutral-700" />}
  </>);
  const cls = 'group flex w-full items-center gap-3 rounded-2xl border border-line bg-white px-4 py-3.5 text-left shadow-[0_2px_10px_rgba(0,0,0,0.025)] transition duration-200 sm:gap-4 sm:px-5 sm:py-4 hover:-translate-y-px hover:border-neutral-300 hover:shadow-[0_8px_24px_rgba(0,0,0,0.06)]';
  if (to) return <Link to={to} className={cls}>{inner}</Link>;
  if (onClick) return <button onClick={onClick} className={cls}>{inner}</button>;
  return <div className={cls}>{inner}</div>;
}

export function Pill({ children }: { children: ReactNode }) {
  return <span className="shrink-0 rounded-xl bg-soft px-4 py-2 text-[15px] font-medium">{children}</span>;
}
