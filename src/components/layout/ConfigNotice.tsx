import { Logo } from '@/components/ui/Logo';
import { Link } from 'react-router-dom';

/** Shown instead of any authenticated screen when Supabase env vars are missing. */
export function ConfigNotice() {
  return (
    <div className="mx-auto flex min-h-screen max-w-xl flex-col justify-center px-4 py-12">
      <Logo />
      <h1 className="mt-8 text-3xl font-extrabold tracking-tight">Supabase isn't configured</h1>
      <p className="mt-3 text-neutral-700">This screen needs a real Supabase backend. Nothing is simulated.</p>
      <ol className="mt-6 list-decimal space-y-2 pl-5 text-[15px] text-neutral-800">
        <li>Copy <code className="rounded bg-soft px-1.5">.env.example</code> to <code className="rounded bg-soft px-1.5">.env.local</code>.</li>
        <li>Set <code className="rounded bg-soft px-1.5">VITE_SUPABASE_URL</code> and <code className="rounded bg-soft px-1.5">VITE_SUPABASE_ANON_KEY</code> (public anon key only).</li>
        <li>Run the SQL migrations in <code className="rounded bg-soft px-1.5">supabase/migrations</code> (see README).</li>
        <li>Restart <code className="rounded bg-soft px-1.5">npm run dev</code>.</li>
      </ol>
      <Link to="/" className="mt-8 font-semibold underline">Back to the landing page</Link>
    </div>
  );
}
