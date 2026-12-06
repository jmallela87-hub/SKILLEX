import { useParams } from 'react-router-dom';
import { getInfoDoc } from '@/lib/content';
import { InfoDocView } from '@/components/InfoDocView';
import { EmptyState } from '@/components/ui/Misc';
import { FileQuestion } from 'lucide-react';
import { SettingsHeader } from './SettingsUI';

export default function AboutDetail() {
  const doc = getInfoDoc(useParams().slug);
  if (!doc) return <EmptyState icon={FileQuestion} title="Page not found" />;
  return (
    <div className="max-w-3xl">
      <SettingsHeader title={doc.title} subtitle={doc.subtitle} back="/settings/about" />
      <InfoDocView doc={doc} />
    </div>
  );
}
