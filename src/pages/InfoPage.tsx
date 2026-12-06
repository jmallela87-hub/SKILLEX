import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { Logo } from '@/components/ui/Logo';
import { getInfoDoc } from '@/lib/content';
import { InfoDocView } from '@/components/InfoDocView';
import NotFound from './NotFound';

export default function InfoPage() {
  const doc = getInfoDoc(useParams().slug);
  if (!doc) return <NotFound />;
  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <Logo />
      <Link to="/" className="mt-8 inline-flex items-center gap-2 text-sm font-semibold"><ArrowLeft className="h-4 w-4" />Back</Link>
      <h1 className="mt-4 text-4xl font-extrabold tracking-tight">{doc.title}</h1>
      <p className="mb-8 mt-1 text-mute">{doc.subtitle}</p>
      <InfoDocView doc={doc} />
    </div>
  );
}
