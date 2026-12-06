import { useState } from 'react';
import { Check } from 'lucide-react';
import { useMe } from '@/hooks/useAuth';
import { useToast } from '@/components/ui/Toast';
import { updateMyProfile } from '@/services/profiles';
import { toMessage } from '@/lib/errors';
import { LOCATION_LABELS } from '@/lib/options';
import type { LocationVisibility } from '@/types';
import { SettingsHeader } from './SettingsUI';

export default function LocationPrivacy() {
  const { user, profile, refreshProfile } = useMe();
  const toast = useToast();
  const [saving, setSaving] = useState<LocationVisibility | null>(null);
  const example = { city: [profile.city, profile.country].filter(Boolean).join(', ') || 'Your city, Country', country: profile.country || 'Country', hidden: 'Not shown' };
  return (
    <div className="max-w-3xl">
      <SettingsHeader title="Location Privacy" subtitle="Choose what others see. SKILLEX never collects GPS or street addresses." back="/settings/privacy" />
      <div className="space-y-3" role="radiogroup" aria-label="Location visibility">
        {(Object.keys(LOCATION_LABELS) as LocationVisibility[]).map((k) => {
          const active = profile.location_visibility === k;
          return (
            <button key={k} role="radio" aria-checked={active} disabled={!!saving}
              onClick={async () => { if (active) return; setSaving(k); try { await updateMyProfile(user.id, { location_visibility: k }); await refreshProfile(); toast('Location privacy updated'); } catch (e) { toast(toMessage(e), 'error'); } finally { setSaving(null); } }}
              className={`flex w-full items-center gap-4 rounded-2xl border px-5 py-5 text-left ${active ? 'border-ink' : 'border-line hover:border-neutral-400'}`}>
              <span className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 ${active ? 'border-ink bg-ink' : 'border-neutral-400'}`}>{active && <Check className="h-3.5 w-3.5 text-white" strokeWidth={3} />}</span>
              <span className="flex-1"><span className="block text-lg font-bold">{LOCATION_LABELS[k].title}</span><span className="block text-[15px] text-neutral-700">{LOCATION_LABELS[k].text}</span></span>
              <span className="rounded-lg bg-soft px-3 py-1.5 text-sm">{example[k]}</span>
            </button>
          );
        })}
      </div>
      <p className="mt-4 text-sm text-mute">Location filters in Explore only match what you choose to show here. To change the city itself, edit your profile.</p>
    </div>
  );
}
