import { Mail } from 'lucide-react';
import { CONTACT_EMAIL, type InfoDoc } from '@/lib/content';

export function InfoDocView({ doc }: { doc: InfoDoc }) {
  return (
    <article className="max-w-2xl space-y-6 text-[15px] leading-relaxed text-neutral-800">
      {doc.body.map((s, i) => (
        <section key={i}>
          {s.h && <h2 className="mb-2 text-lg font-bold text-ink">{s.h}</h2>}
          {s.p.map((p, j) => <p key={j} className={`mb-2 ${p.startsWith('Template notice') ? 'rounded-xl border border-line bg-soft px-4 py-3 text-sm' : ''}`}>{p}</p>)}
        </section>
      ))}
      {doc.slug === 'contact' && (CONTACT_EMAIL
        ? <a href={`mailto:${CONTACT_EMAIL}`} className="inline-flex h-11 items-center gap-2 rounded-xl bg-ink px-5 font-semibold text-white"><Mail className="h-4 w-4" />{CONTACT_EMAIL}</a>
        : <p className="rounded-xl border border-line bg-soft px-4 py-3 text-sm">No contact email is configured for this deployment yet (set <code>VITE_CONTACT_EMAIL</code>).</p>)}
    </article>
  );
}
