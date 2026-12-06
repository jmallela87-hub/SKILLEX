import { ArrowUpRight } from 'lucide-react';

/** Four-point star used across the brand illustrations. */
function Star({ cx, cy, r }: { cx: number; cy: number; r: number }) {
  const k = r * 0.22;
  const d = `M${cx} ${cy - r} C${cx + k * 0.3} ${cy - k} ${cx + k} ${cy - k * 0.3} ${cx + r} ${cy}
             C${cx + k} ${cy + k * 0.3} ${cx + k * 0.3} ${cy + k} ${cx} ${cy + r}
             C${cx - k * 0.3} ${cy + k} ${cx - k} ${cy + k * 0.3} ${cx - r} ${cy}
             C${cx - k} ${cy - k * 0.3} ${cx - k * 0.3} ${cy - k} ${cx} ${cy - r}Z`;
  return <path d={d} fill="#0a0a0a" />;
}

const labels = [
  { text: 'Learn', x: 52, y: 6 },
  { text: 'Share', x: 6, y: 27 },
  { text: 'Teach', x: 86, y: 25 },
  { text: 'Collaborate', x: 66, y: 64 },
  { text: 'Build', x: 6, y: 86 },
];

export function OrbitIllustration() {
  return (
    <div className="relative mx-auto aspect-[1.15/1] w-full max-w-[520px]" aria-hidden="true">
      <svg viewBox="0 0 460 400" className="absolute inset-0 h-full w-full">
        <g transform="rotate(-28 230 200)" fill="none" stroke="#0a0a0a" strokeWidth="1.3">
          <ellipse cx="230" cy="200" rx="200" ry="118" />
          <ellipse cx="230" cy="200" rx="140" ry="78" />
        </g>
        <Star cx={232} cy={198} r={52} />
        <g fill="#0a0a0a">
          <circle cx="248" cy="70" r="5" /><circle cx="122" cy="132" r="5" /><circle cx="388" cy="134" r="5" />
          <circle cx="300" cy="282" r="5" /><circle cx="70" cy="345" r="5" />
        </g>
        <g stroke="#0a0a0a" strokeWidth="1.3"><path d="M248 70l6 26" /><path d="M70 345l4-18" /><path d="M150 168l9 6" /></g>
      </svg>
      {labels.map((l) => (
        <span key={l.text} style={{ left: `${l.x}%`, top: `${l.y}%` }}
          className="absolute inline-flex items-center gap-0.5 text-[15px] font-bold sm:text-lg">
          {l.text}<ArrowUpRight className="h-4 w-4" />
        </span>
      ))}
    </div>
  );
}

export function RingsIllustration() {
  return (
    <div className="relative mx-auto aspect-square w-full max-w-[380px]" aria-hidden="true">
      <svg viewBox="0 0 380 380" className="h-full w-full">
        <g fill="none" stroke="#0a0a0a" strokeWidth="1.1" transform="rotate(-18 190 190)">
          {Array.from({ length: 8 }).map((_, i) => <ellipse key={i} cx={176 + i * 5} cy={194 - i * 2} rx="140" ry="102" />)}
        </g>
        <Star cx={186} cy={192} r={26} />
        <g stroke="#0a0a0a" strokeWidth="1.6" fill="none">
          <path d="M28 40V22h18" /><path d="M352 340v18h-18" /><path d="M28 340v18h18" /><path d="M334 22h18v18" />
        </g>
      </svg>
    </div>
  );
}

export function ArcLines({ side }: { side: 'left' | 'right' }) {
  return (
    <svg viewBox="0 0 160 160" className={`pointer-events-none absolute top-0 hidden h-full md:block ${side === 'left' ? 'left-0' : 'right-0 -scale-x-100'}`} aria-hidden="true">
      <g fill="none" stroke="#0a0a0a" strokeWidth="1">
        {Array.from({ length: 7 }).map((_, i) => <path key={i} d={`M${20 + i * 14} 0 C ${-20 + i * 14} 60, ${-20 + i * 14} 100, ${20 + i * 14} 160`} />)}
      </g>
    </svg>
  );
}
