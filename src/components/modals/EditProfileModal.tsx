import { useEffect, useState, type FormEvent } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Input, Select, Textarea } from '@/components/ui/Field';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Misc';
import { SkillInput } from '@/components/ui/SkillInput';
import { useMe } from '@/hooks/useAuth';
import { useToast } from '@/components/ui/Toast';
import { listLanguages } from '@/services/reference';
import { isUsernameAvailable } from '@/services/auth';
import { setMyLanguages, setMyLearningInterests, setMySkills, updateMyProfile } from '@/services/profiles';
import { toMessage } from '@/lib/errors';
import { hasErrors, maxLen, validateCity, validateFullName, validateUsername } from '@/lib/validation';
import { PREFERENCE_LABELS } from '@/lib/options';
import type { Language, LearningPreference, Level } from '@/types';

export type EditSection = 'basic' | 'education' | 'skills' | 'learning' | 'languages';

export function EditProfileModal({ open, onClose, section = 'basic' }: { open: boolean; onClose: () => void; section?: EditSection }) {
  const { user, profile, refreshProfile } = useMe();
  const toast = useToast();
  const [languages, setLanguages] = useState<Language[]>([]);
  const [saving, setSaving] = useState(false);
  const [errs, setErrs] = useState<Record<string, string | undefined>>({});
  const init = () => ({
    full_name: profile.full_name, username: profile.username, bio: profile.bio, country: profile.country, city: profile.city,
    region: profile.region, profession: profile.profession, education: profile.education, experience_level: profile.experience_level as Level,
    learning_goals: profile.learning_goals, learning_preferences: profile.learning_preferences as LearningPreference[],
    skills: profile.skills.map((s) => s.name), learning: profile.learning.map((s) => s.name), languageIds: profile.languages.map((l) => l.id),
  });
  const [f, setF] = useState(init);

  useEffect(() => { if (open) { setF(init()); setErrs({}); listLanguages().then(setLanguages).catch(() => undefined); } // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  useEffect(() => { if (open) setTimeout(() => document.getElementById(`edit-${section}`)?.scrollIntoView({ block: 'start' }), 60); }, [open, section]);

  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => { setF((s) => ({ ...s, [k]: v })); setErrs((e) => ({ ...e, [k]: undefined })); };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const er = {
      full_name: validateFullName(f.full_name), username: validateUsername(f.username), bio: maxLen(f.bio, 280, 'Bio'),
      country: maxLen(f.country, 60, 'Country'), city: validateCity(f.city), region: validateCity(f.region),
      profession: maxLen(f.profession, 80, 'Profession'), education: maxLen(f.education, 120, 'Education'),
      learning_goals: maxLen(f.learning_goals, 500, 'Learning goals'),
    };
    setErrs(er); if (hasErrors(er)) return;
    setSaving(true);
    try {
      if (f.username !== profile.username && !(await isUsernameAvailable(f.username))) { setErrs({ username: 'That username is already taken.' }); return; }
      await updateMyProfile(user.id, {
        full_name: f.full_name.trim(), username: f.username, bio: f.bio.trim(), country: f.country.trim(), city: f.city.trim(),
        region: f.region.trim(), profession: f.profession.trim(), education: f.education.trim(), experience_level: f.experience_level,
        learning_goals: f.learning_goals.trim(), learning_preferences: f.learning_preferences,
      });
      await Promise.all([setMySkills(f.skills), setMyLearningInterests(f.learning), setMyLanguages(f.languageIds)]);
      await refreshProfile();
      toast('Profile updated'); onClose();
    } catch (e) { toast(toMessage(e), 'error'); } finally { setSaving(false); }
  };

  const H = ({ id, children }: { id: string; children: string }) => <h3 id={`edit-${id}`} className="scroll-mt-4 pt-2 text-sm font-bold uppercase tracking-wider text-mute">{children}</h3>;

  return (
    <Modal open={open} onClose={onClose} title="Edit Profile" width="max-w-2xl">
      <form onSubmit={submit} className="space-y-5" noValidate>
        <H id="basic">Basic information</H>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Full name" value={f.full_name} onChange={(e) => set('full_name', e.target.value)} error={errs.full_name} maxLength={80} />
          <Input label="Username" value={f.username} onChange={(e) => set('username', e.target.value.toLowerCase())} error={errs.username} maxLength={24} />
        </div>
        <Textarea label="Bio" value={f.bio} onChange={(e) => set('bio', e.target.value)} error={errs.bio} maxChars={280} />
        <div className="grid gap-4 sm:grid-cols-3">
          <Input label="Country" value={f.country} onChange={(e) => set('country', e.target.value)} error={errs.country} maxLength={60} />
          <Input label="City" value={f.city} onChange={(e) => set('city', e.target.value)} error={errs.city} maxLength={60} />
          <Input label="State / region" value={f.region} onChange={(e) => set('region', e.target.value)} error={errs.region} maxLength={60} />
        </div>
        <H id="education">Education & profession</H>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Profession" value={f.profession} onChange={(e) => set('profession', e.target.value)} error={errs.profession} maxLength={80} />
          <Input label="Education" value={f.education} onChange={(e) => set('education', e.target.value)} error={errs.education} maxLength={120} />
        </div>
        <Select label="Experience level" value={f.experience_level} onChange={(e) => set('experience_level', e.target.value as Level)}>
          <option value="beginner">Beginner</option><option value="intermediate">Intermediate</option><option value="advanced">Advanced</option>
        </Select>
        <H id="skills">Skills I know</H>
        <SkillInput value={f.skills} onChange={(v) => set('skills', v)} />
        <H id="learning">Skills I want to learn</H>
        <SkillInput value={f.learning} onChange={(v) => set('learning', v)} />
        <Textarea label="Learning goals" value={f.learning_goals} onChange={(e) => set('learning_goals', e.target.value)} error={errs.learning_goals} maxChars={500} />
        <H id="languages">Languages & preferences</H>
        <div className="flex flex-wrap gap-2">
          {languages.map((l) => <Chip key={l.id} size="sm" active={f.languageIds.includes(l.id)}
            onClick={() => set('languageIds', f.languageIds.includes(l.id) ? f.languageIds.filter((x) => x !== l.id) : [...f.languageIds, l.id])}>{l.name}</Chip>)}
        </div>
        <div className="flex flex-wrap gap-2">
          {(Object.keys(PREFERENCE_LABELS) as LearningPreference[]).map((k) => <Chip key={k} size="sm" active={f.learning_preferences.includes(k)}
            onClick={() => set('learning_preferences', f.learning_preferences.includes(k) ? f.learning_preferences.filter((x) => x !== k) : [...f.learning_preferences, k])}>{PREFERENCE_LABELS[k]}</Chip>)}
        </div>
        <div className="sticky bottom-0 -mx-6 -mb-6 flex justify-end gap-2 border-t border-line bg-white px-6 py-4">
          <Button variant="secondary" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button type="submit" loading={saving}>Save Changes</Button>
        </div>
      </form>
    </Modal>
  );
}
