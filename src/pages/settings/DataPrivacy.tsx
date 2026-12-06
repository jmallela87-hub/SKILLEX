import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, ShieldCheck, Trash2 } from 'lucide-react';
import { useMe } from '@/hooks/useAuth';
import { useToast } from '@/components/ui/Toast';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Misc';
import { exportMyData } from '@/services/account';
import { toMessage } from '@/lib/errors';
import { SettingsHeader } from './SettingsUI';

export default function DataPrivacy() {
  const { user, profile } = useMe();
  const toast = useToast();
  const [loading, setLoading] = useState(false);
  const download = async () => {
    setLoading(true);
    try {
      const data = await exportMyData(user.id);
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
      const a = document.createElement('a'); a.href = url; a.download = `skillex-data-${profile.username}.json`; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast('Your data export has downloaded');
    } catch (e) { toast(toMessage(e), 'error'); } finally { setLoading(false); }
  };
  return (
    <div className="max-w-3xl">
      <SettingsHeader title="Data & Account Privacy" subtitle="What SKILLEX stores about you, and your controls." back="/settings/privacy" />
      <Card className="p-6">
        <h2 className="flex items-center gap-2 text-lg font-bold"><ShieldCheck className="h-5 w-5" />What we store</h2>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 text-[15px] text-neutral-800">
          <li>Your email and a hashed password, managed by Supabase Auth. Plaintext passwords are never stored.</li>
          <li>Profile details you entered, including city-level location only.</li>
          <li>Skills, learning interests, languages, posts, requests, messages, projects, communities, saved items and activity.</li>
          <li>Private messages are readable only by members of that conversation (enforced in the database).</li>
        </ul>
      </Card>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <Card className="p-6">
          <h3 className="font-bold">Export your data</h3>
          <p className="mt-1 text-sm text-mute">Download everything linked to your account as a JSON file.</p>
          <Button className="mt-4" loading={loading} icon={<Download className="h-4 w-4" />} onClick={download}>Download my data</Button>
        </Card>
        <Card className="p-6">
          <h3 className="font-bold">Delete your account</h3>
          <p className="mt-1 text-sm text-mute">Permanently remove your account and data.</p>
          <Link to="/settings/account" className="mt-4 inline-flex h-11 items-center gap-2 rounded-xl border border-red-200 px-4 font-semibold text-red-600 hover:border-red-500"><Trash2 className="h-4 w-4" />Go to Delete Account</Link>
        </Card>
      </div>
    </div>
  );
}
