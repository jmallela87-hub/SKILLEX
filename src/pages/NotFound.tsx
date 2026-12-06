import { Link } from 'react-router-dom';
import { Logo } from '@/components/ui/Logo';
export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-4 text-center">
      <Logo />
      <h1 className="mt-8 text-5xl font-extrabold">404</h1>
      <p className="mt-2 text-mute">This page doesn't exist.</p>
      <Link to="/" className="mt-6 inline-flex h-11 items-center rounded-xl bg-ink px-5 font-semibold text-white">Go home</Link>
    </div>
  );
}
