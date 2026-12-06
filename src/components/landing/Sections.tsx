import { ArrowRight, ArrowUpRight, Check, Infinity as InfinityIcon, Layers, Sparkles, Users, GraduationCap, BarChart3, Zap, Menu as MenuIcon, X } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Logo } from '@/components/ui/Logo';
import { OrbitIllustration, RingsIllustration, ArcLines } from './Illustrations';

const NAV = [
  { label: 'Home', href: '#hero' },
  { label: 'Explore', href: '#how-it-works' },
  { label: 'Communities', href: '#what-you-can-do' },
  { label: 'AI Hub', href: '#what-you-can-do' },
  { label: 'About', href: '#why-skillex' },
];

export function LandingNav({ onSignIn, onGetStarted, authed }: { onSignIn: () => void; onGetStarted: () => void; authed: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <header className="sticky top-0 z-40 border-b border-transparent bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:h-20 sm:px-6">
        <Logo />
        <nav className="hidden items-center gap-8 text-sm font-medium lg:flex" aria-label="Primary">
          {NAV.map((n, i) => <a key={n.label} href={n.href} className={i === 0 ? 'font-bold' : 'text-neutral-700 hover:text-ink'}>{n.label}</a>)}
        </nav>
        <div className="hidden items-center gap-3 sm:flex">
          {!authed && <button onClick={onSignIn} className="h-10 rounded-xl border border-neutral-300 px-4 text-sm font-semibold hover:border-ink">Sign In</button>}
          <button onClick={onGetStarted} className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-ink px-4 text-sm font-semibold text-white hover:bg-neutral-800">
            {authed ? 'Open Dashboard' : 'Get Started'} <ArrowUpRight className="h-4 w-4" />
          </button>
        </div>
        <button className="rounded-lg p-2 sm:hidden lg:hidden" onClick={() => setOpen((o) => !o)} aria-label="Toggle menu" aria-expanded={open}>
          {open ? <X className="h-6 w-6" /> : <MenuIcon className="h-6 w-6" />}
        </button>
      </div>
      {open && (
        <div className="border-t border-line bg-white px-4 pb-4 sm:hidden">
          {NAV.map((n) => <a key={n.label} href={n.href} onClick={() => setOpen(false)} className="block py-3 font-medium">{n.label}</a>)}
          <div className="mt-2 flex gap-3">
            {!authed && <button onClick={() => { setOpen(false); onSignIn(); }} className="h-11 flex-1 rounded-xl border border-neutral-300 font-semibold">Sign In</button>}
            <button onClick={() => { setOpen(false); onGetStarted(); }} className="h-11 flex-1 rounded-xl bg-ink font-semibold text-white">{authed ? 'Dashboard' : 'Get Started'}</button>
          </div>
        </div>
      )}
    </header>
  );
}

export function Hero({ onGetStarted, onExplore }: { onGetStarted: () => void; onExplore: () => void }) {
  return (
    <section id="hero" className="mx-auto grid max-w-6xl scroll-mt-24 items-center gap-10 px-4 pb-14 pt-8 sm:px-6 md:grid-cols-2 md:pt-12">
      <div>
        <h1 className="text-[44px] font-extrabold leading-[1.02] tracking-[-0.035em] sm:text-6xl lg:text-[68px]">
          Exchange<br />Skills.<br />Build Together.<br />
          <span className="relative inline-block">Grow Further.
            <svg viewBox="0 0 300 14" className="absolute -bottom-3 left-0 w-[92%]" aria-hidden="true"><path d="M3 10 C 80 2, 200 2, 297 8" stroke="#0a0a0a" strokeWidth="3" fill="none" strokeLinecap="round" /></svg>
          </span>
        </h1>
        <p className="mt-8 max-w-md text-[17px] leading-relaxed text-neutral-700">A public space to learn, teach, collaborate and create real projects with people like you.</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <button onClick={onGetStarted} className="inline-flex h-12 items-center gap-2 rounded-xl bg-ink px-5 font-semibold text-white hover:bg-neutral-800">Get Started Free <ArrowRight className="h-4 w-4" /></button>
          <button onClick={onExplore} className="inline-flex h-12 items-center rounded-xl border border-neutral-300 px-5 font-semibold hover:border-ink">Explore Skills</button>
        </div>
      </div>
      <OrbitIllustration />
    </section>
  );
}

const VALUES = [
  { icon: InfinityIcon, title: 'All Access', text: 'For everyone' },
  { icon: Layers, title: 'Free Exchange', text: 'Share & learn skills' },
  { icon: Sparkles, title: 'AI + Community', text: 'Learn smarter, together' },
  { icon: Users, title: 'Real Projects', text: 'Build, not just learn' },
];

export function CoreValues() {
  return (
    <section id="core-values" className="scroll-mt-24 border-y border-line bg-white">
      <div className="mx-auto grid max-w-6xl grid-cols-2 gap-y-6 px-4 py-7 sm:px-6 lg:grid-cols-4">
        {VALUES.map((v, i) => (
          <div key={v.title} className={`flex items-center gap-3.5 lg:px-6 ${i > 0 ? 'lg:border-l lg:border-neutral-300' : 'lg:pl-0'}`}>
            <v.icon className="h-8 w-8 shrink-0" strokeWidth={1.6} />
            <div><p className="text-[17px] font-bold">{v.title}</p><p className="text-sm text-neutral-600">{v.text}</p></div>
          </div>
        ))}
      </div>
    </section>
  );
}

const STEPS = [
  { n: '01', t: 'Find skills', rot: '-rotate-[14deg]' },
  { n: '02', t: 'Exchange & learn', rot: 'rotate-[12deg]' },
  { n: '03', t: 'Collaborate on projects', rot: '-rotate-[12deg]' },
  { n: '04', t: 'Grow together', rot: 'rotate-[12deg]', dark: true },
];

export function HowItWorks() {
  return (
    <section id="how-it-works" className="mx-auto max-w-6xl scroll-mt-24 px-4 py-16 sm:px-6">
      <div className="grid items-center gap-10 lg:grid-cols-[300px_1fr]">
        <div>
          <p className="flex items-center gap-3 text-xs font-bold tracking-wider">HOW IT WORKS <span className="h-px w-9 bg-ink" /></p>
          <h2 className="mt-4 text-4xl font-extrabold leading-[1.05] tracking-tight">A simple flow from learning to building.</h2>
        </div>
        <ol className="grid grid-cols-2 gap-6 sm:grid-cols-4">
          {STEPS.map((s, i) => (
            <li key={s.n} className="relative flex justify-center">
              <div className={`flex aspect-square w-full max-w-[130px] flex-col justify-center rounded-2xl border-2 p-4 ${s.rot} ${s.dark ? 'border-ink bg-ink text-white' : 'border-ink bg-white'}`}>
                <span className="text-lg font-extrabold">{s.n}</span>
                <span className="mt-2 text-[15px] font-bold leading-tight">{s.t}</span>
              </div>
              {i < 3 && <span className="absolute -right-5 top-1/2 hidden w-6 border-t-2 border-dashed border-ink sm:block" aria-hidden="true" />}
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

const FEATURES = [
  { icon: GraduationCap, t: 'Skill Exchange', d: 'Teach what you know. Learn what you need.' },
  { icon: Layers, t: 'Project Collaboration', d: 'Find teammates and build real ideas.' },
  { icon: Users, t: 'Communities', d: 'Join interest based groups and discussions.' },
  { icon: Sparkles, t: 'AI Hub', d: 'Coming soon — help with learning, planning and creating.' },
  { icon: BarChart3, t: 'Skill Passport', d: 'Showcase your skills, projects and contributions.' },
  { icon: Zap, t: 'All for Free', d: 'No paywalls. No limits, on learning or sharing.' },
];

export function WhatYouCanDo() {
  return (
    <section id="what-you-can-do" className="scroll-mt-24 px-4 sm:px-6">
      <div className="mx-auto grid max-w-6xl gap-10 rounded-3xl bg-soft px-6 py-10 sm:px-10 lg:grid-cols-[280px_1fr]">
        <div>
          <p className="flex items-center gap-3 text-xs font-bold tracking-wider">WHAT YOU CAN DO <span className="h-px w-9 bg-ink" /></p>
          <h2 className="mt-5 text-4xl font-extrabold leading-[1.05] tracking-tight">More than learning.</h2>
          <p className="mt-5 text-[15px] text-neutral-700">A complete space for skill exchange, collaboration and real growth.</p>
        </div>
        <div className="grid gap-x-8 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <div key={f.t} className="border-neutral-300 lg:border-l lg:pl-6 [&:nth-child(3n+1)]:lg:border-l-0 [&:nth-child(3n+1)]:lg:pl-0">
              <f.icon className="h-6 w-6" strokeWidth={1.7} />
              <p className="mt-2 font-bold">{f.t}</p>
              <p className="mt-1 text-sm leading-relaxed text-neutral-700">{f.d}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function WhySkillex() {
  return (
    <section id="why-skillex" className="mx-auto grid max-w-6xl scroll-mt-24 items-center gap-10 px-4 py-16 sm:px-6 md:grid-cols-2">
      <RingsIllustration />
      <div>
        <p className="flex items-center gap-3 text-xs font-bold tracking-wider">WHY SKILLEX <span className="h-px w-9 bg-ink" /></p>
        <h2 className="mt-4 text-4xl font-extrabold leading-[1.08] tracking-tight">A community that turns skills into opportunities.</h2>
        <ul className="mt-7 space-y-4">
          {['Learn from real people, not just content.', 'Turn your skills into real projects.', 'Get support from a like minded community.'].map((t) => (
            <li key={t} className="flex items-center gap-3 text-[17px]"><span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-ink"><Check className="h-3.5 w-3.5 text-white" strokeWidth={3} /></span>{t}</li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function CTA({ onGetStarted }: { onGetStarted: () => void }) {
  return (
    <section id="cta" className="bg-white px-4 sm:px-6">
      <div className="relative mx-auto max-w-6xl overflow-hidden rounded-3xl border-2 border-ink bg-white px-6 py-12 text-center">
        <ArcLines side="left" /><ArcLines side="right" />
        <p className="text-xs font-bold tracking-wider">READY TO START?</p>
        <h2 className="mt-2 text-4xl font-extrabold tracking-tight sm:text-5xl">Join SKILLEX Today.</h2>
        <p className="mt-2 text-lg text-neutral-700">Learn. Share. Build. Grow.</p>
        <button onClick={onGetStarted} className="mt-6 inline-flex h-12 items-center gap-2 rounded-xl bg-ink px-6 font-semibold text-white hover:bg-neutral-800">Get Started Free <ArrowRight className="h-4 w-4" /></button>
      </div>
    </section>
  );
}

export function Footer() {
  const links = [
    { label: 'About', to: '/info/mission' }, { label: 'Guidelines', to: '/info/guidelines' },
    { label: 'Privacy', to: '/info/privacy' }, { label: 'Terms', to: '/info/terms' }, { label: 'Contact', to: '/info/contact' },
  ];
  return (
    <footer className="mx-auto flex max-w-6xl flex-col items-start gap-5 px-4 py-8 sm:px-6 md:flex-row md:items-center md:justify-between">
      <div className="flex items-center gap-4">
        <Logo size="md" />
        <span className="h-8 w-px bg-neutral-300" />
        <p className="max-w-[180px] text-xs text-neutral-600">A global skill exchange and collaboration platform.</p>
      </div>
      <nav className="flex flex-wrap gap-x-7 gap-y-2 text-sm font-medium" aria-label="Footer">
        {links.map((l) => <Link key={l.label} to={l.to} className="hover:underline">{l.label}</Link>)}
      </nav>
      <p className="text-xs text-neutral-500">© {new Date().getFullYear()} SKILLEX</p>
    </footer>
  );
}

