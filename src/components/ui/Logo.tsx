import { Link } from 'react-router-dom';

export function LogoMark({ className = 'h-7 w-7', inverted = false }: { className?: string; inverted?: boolean }) {
  const c = inverted ? '#fff' : '#0a0a0a';
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <path d="M20.5 2 7 15.6h8.2L11.4 30 25 16.2h-8.4L20.5 2Z" fill={c} />
      <path d="M13.2 9.2 7 15.6h4.6l3.9-4.1-2.3-2.3Z" fill={c} opacity=".55" />
    </svg>
  );
}

export function Logo({ to = '/', inverted = false, size = 'md' }: { to?: string; inverted?: boolean; size?: 'sm' | 'md' | 'lg' }) {
  const text = size === 'lg' ? 'text-[28px]' : size === 'sm' ? 'text-lg' : 'text-[22px]';
  const mark = size === 'lg' ? 'h-9 w-9' : size === 'sm' ? 'h-6 w-6' : 'h-7 w-7';
  return (
    <Link to={to} className={`inline-flex items-center gap-1.5 font-extrabold tracking-tight ${text} ${inverted ? 'text-white' : 'text-ink'}`} aria-label="SKILLEX home">
      <LogoMark className={mark} inverted={inverted} />
      SKILLEX
    </Link>
  );
}
