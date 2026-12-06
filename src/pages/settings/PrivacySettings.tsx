import { useState } from 'react';
import { Ban, Database, MapPin, Search, Users } from 'lucide-react';
import { useMe } from '@/hooks/useAuth';
import { useToast } from '@/components/ui/Toast';
import { Toggle } from '@/components/ui/Misc';
import { updateMyProfile } from '@/services/profiles';
import { toMessage } from '@/lib/errors';
import { LOCATION_LABELS, REQUEST_PERMISSION_LABELS } from '@/lib/options';
import type { RequestPermission } from '@/types';
import { SettingsHeader, SettingsRow } from './SettingsUI';

export default function PrivacySettings() {
  const { user, profile, refreshProfile } = useMe();
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const save = async (patch: Parameters<typeof updateMyProfile>[1], msg: string) => {
    setSaving(true);
    try { await updateMyProfile(user.id, patch); await refreshProfile(); toast(msg); } catch (e) { toast(toMessage(e), 'error'); } finally { setSaving(false); }
  };
  const loc = LOCATION_LABELS[profile.location_visibility];
  return (
    <div className="max-w-3xl">
      <SettingsHeader title="Privacy & Visibility" subtitle="Control your discoverability and data privacy." back="/settings" />
      <div className="space-y-3">
        <SettingsRow icon={<Search className="h-7 w-7" strokeWidth={1.6} />} title="Profile Discovery" text="Allow others to find you on SKILLEX."
          right={<Toggle label="Profile discovery" checked={profile.discoverable} disabled={saving}
            onChange={(v) => save({ discoverable: v }, v ? 'You can now be found in Explore' : 'You are hidden from Explore and search')} />} />
        <SettingsRow to="/settings/privacy/location" icon={<MapPin className="h-7 w-7" strokeWidth={1.6} />} title="Location Privacy"
          text={`Showing: ${loc.title}. Only your city is ever stored — never an exact address.`} />
        <SettingsRow icon={<Users className="h-7 w-7" strokeWidth={1.6} />} title="Skill Request Permissions" text="Choose who can send you skill requests."
          right={
            <select aria-label="Who can send you skill requests" value={profile.request_permission} disabled={saving}
              onChange={(e) => save({ request_permission: e.target.value as RequestPermission }, 'Request permissions updated')}
              className="h-11 shrink-0 rounded-xl border border-neutral-300 bg-white px-3 text-[15px] font-medium focus:border-ink focus:outline-none">
              {Object.entries(REQUEST_PERMISSION_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>} />
        {profile.request_permission === 'matching_skills' && <p className="px-2 text-sm text-mute">“Matching skills” means only people who can teach at least one skill you want to learn can send you requests.</p>}
        <SettingsRow to="/settings/privacy/blocked" icon={<Ban className="h-7 w-7" strokeWidth={1.6} />} title="Blocked Users" text="View and unblock users you've blocked." />
        <SettingsRow to="/settings/privacy/data" icon={<Database className="h-7 w-7" strokeWidth={1.6} />} title="Data & Account Privacy" text="Manage your personal data and account-related information." />
      </div>
    </div>
  );
}
