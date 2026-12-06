import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { useMe } from '@/hooks/useAuth';
import { Logo } from '@/components/ui/Logo';
import { Button } from '@/components/ui/Button';
import { Input, Select, Textarea } from '@/components/ui/Field';
import { Chip, ErrorBox } from '@/components/ui/Misc';
import { SkillInput } from '@/components/ui/SkillInput';
import { listLanguages } from '@/services/reference';
import { isUsernameAvailable } from '@/services/auth';
import { setMyLanguages, setMyLearningInterests, setMySkills, updateMyProfile } from '@/services/profiles';
import { toMessage } from '@/lib/errors';
import { hasErrors, maxLen, validateCity, validateFullName, validateUsername } from '@/lib/validation';
import { PREFERENCE_LABELS } from '@/lib/options';
import type { Language, LearningPreference, Level } from '@/types';

const STEPS = ['Basic Information', 'Education or Work', 'Skills', 'Learning Goals', 'Preferences'];

export default function Onboarding() {
  const { user, profile, refreshProfile } = useMe();
  const navigate = useNavigate();
  const [step, setStep] = useState(Math.min(Math.max(profile.onboarding_step, 1), 5));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errs, setErrs] = useState<Record<string, string | undefined>>({});
  const [languages, setLanguages] = useState<Language[]>([]);
  const [f, setF] = useState({
    full_name: profile.full_name, username: profile.username, bio: profile.bio, country: profile.country,
    city: profile.city, region: profile.region, profession: profile.profession, education: profile.education,
    experience_level: profile.experience_level as Level, learning_goals: profile.learning_goals,
    learning_preferences: profile.learning_preferences as LearningPreference[],
    skills: profile.skills.map((s) => s.name), learning: profile.learning.map((s) => s.name),
    languageIds: profile.languages.map((l) => l.id),
  });
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => { setF((s) => ({ ...s, [k]: v })); setErrs((e) => ({ ...e, [k]: undefined })); };

  useEffect(() => { listLanguages().then(setLanguages).catch((e) => setError(toMessage(e))); }, []);
  useEffect(() => { window.scrollTo(0, 0); }, [step]);

  function validate(): boolean {
    let e: Record<string, string | undefined> = {};
    if (step === 1) e = {
      full_name: validateFullName(f.full_name), username: validateUsername(f.username),
      bio: maxLen(f.bio, 280, 'Bio'), country: f.country.trim() ? maxLen(f.country, 60, 'Country') : 'Country is required.',
      city: validateCity(f.city), region: validateCity(f.region),
    };
    if (step === 2) e = {
      profession: f.profession.trim() || f.education.trim() ? maxLen(f.profession, 80, 'Profession') : 'Add your profession or education.',
      education: maxLen(f.education, 120, 'Education'),
    };
    if (step === 3) e = { skills: f.skills.length ? undefined : 'Add at least one skill you know.' };
    if (step === 4) e = { learning: f.learning.length ? undefined : 'Add at least one skill you want to learn.', learning_goals: maxLen(f.learning_goals, 500, 'Learning goals') };
    if (step === 5) e = { languageIds: f.languageIds.length ? undefined : 'Pick at least one language.' };
    setErrs(e);
    return !hasErrors(e);
  }

  async function next() {
    setError(null);
    if (!validate()) return;
    setSaving(true);
    try {
      const nextStep = Math.min(step + 1, 5);
      if (step === 1) {
        if (f.username !== profile.username && !(await isUsernameAvailable(f.username))) { setErrs({ username: 'That username is already taken.' }); return; }
        await updateMyProfile(user.id, { full_name: f.full_name.trim(), username: f.username, bio: f.bio.trim(), country: f.country.trim(), city: f.city.trim(), region: f.region.trim(), onboarding_step: nextStep });
      } else if (step === 2) {
        await updateMyProfile(user.id, { profession: f.profession.trim(), education: f.education.trim(), experience_level: f.experience_level, onboarding_step: nextStep });
      } else if (step === 3) {
        await setMySkills(f.skills); await updateMyProfile(user.id, { onboarding_step: nextStep });
      } else if (step === 4) {
        await setMyLearningInterests(f.learning); await updateMyProfile(user.id, { learning_goals: f.learning_goals.trim(), onboarding_step: nextStep });
      } else {
        await setMyLanguages(f.languageIds);
        await updateMyProfile(user.id, { learning_preferences: f.learning_preferences, onboarding_step: 5, onboarding_completed: true });
        await refreshProfile();
        navigate('/onboarding/complete', { replace: true });
        return;
      }
      await refreshProfile();
      setStep(nextStep);
    } catch (e) { setError(toMessage(e)); }
    finally { setSaving(false); }
  }

  return (
    <div className="min-h-dvh min-w-0 overflow-x-clip bg-white">
      <header className="flex h-16 items-center justify-between gap-3 border-b border-line px-3 sm:h-20 sm:px-8">
        <Logo to="/" />
        <span className="text-sm font-medium text-mute">Step {step} of 5</span>
      </header>
      <div className="mx-auto w-full max-w-2xl px-3 py-7 sm:px-6 sm:py-10">
        <ol className="mb-8 grid grid-cols-5 gap-1.5 sm:mb-10 sm:gap-2" aria-label="Onboarding progress">
          {STEPS.map((s, i) => (
            <li key={s} className="flex flex-col gap-2">
              <span className={`h-1.5 rounded-full ${i + 1 <= step ? 'bg-ink' : 'bg-neutral-200'}`} />
              <span className={`hidden text-xs font-medium sm:block ${i + 1 === step ? 'text-ink' : 'text-mute'}`}>{i + 1 < step && <Check className="mr-1 inline h-3 w-3" />}{s}</span>
            </li>
          ))}
        </ol>

        <h1 className="text-[clamp(1.75rem,6vw,2.25rem)] font-extrabold leading-tight tracking-tight">{STEPS[step - 1]}</h1>
        <p className="mt-2 text-neutral-700">{[
          'Tell the community who you are. Only your city is ever shown — never an address.',
          'What do you do, and what are you studying or have studied?',
          'Add the skills you can teach or share with others.',
          'What do you want to learn next, and what are you aiming for?',
          'Which languages do you speak, and how do you like to learn?',
        ][step - 1]}</p>

        <div key={step} className="mt-8 animate-[slidein_.25s_ease-out] space-y-5">
          {step === 1 && (<>
            <div className="grid gap-5 sm:grid-cols-2">
              <Input label="Full name" value={f.full_name} onChange={(e) => set('full_name', e.target.value)} error={errs.full_name} maxLength={80} autoComplete="name" />
              <Input label="Username" value={f.username} onChange={(e) => set('username', e.target.value.toLowerCase())} error={errs.username} maxLength={24} hint="Lowercase letters, numbers, underscore" />
            </div>
            <Textarea label="Bio" value={f.bio} onChange={(e) => set('bio', e.target.value)} error={errs.bio} maxChars={280} placeholder="Learning, building and collaborating on real projects." />
            <div className="grid gap-5 sm:grid-cols-3">
              <Input label="Country" value={f.country} onChange={(e) => set('country', e.target.value)} error={errs.country} maxLength={60} autoComplete="country-name" />
              <Input label="City" value={f.city} onChange={(e) => set('city', e.target.value)} error={errs.city} maxLength={60} placeholder="e.g. Tirupati" />
              <Input label="State / region" value={f.region} onChange={(e) => set('region', e.target.value)} error={errs.region} maxLength={60} placeholder="Optional" />
            </div>
          </>)}
          {step === 2 && (<>
            <Input label="Profession" value={f.profession} onChange={(e) => set('profession', e.target.value)} error={errs.profession} maxLength={80} placeholder="e.g. Student, Web developer" />
            <Input label="Education" value={f.education} onChange={(e) => set('education', e.target.value)} error={errs.education} maxLength={120} placeholder="e.g. B.Tech CSE, Intermediate (MPC)" />
            <Select label="Overall experience level" value={f.experience_level} onChange={(e) => set('experience_level', e.target.value as Level)}>
              <option value="beginner">Beginner</option><option value="intermediate">Intermediate</option><option value="advanced">Advanced</option>
            </Select>
          </>)}
          {step === 3 && <SkillInput label="Skills you know" value={f.skills} onChange={(v) => set('skills', v)} error={errs.skills} />}
          {step === 4 && (<>
            <SkillInput label="Skills you want to learn" value={f.learning} onChange={(v) => set('learning', v)} error={errs.learning} />
            <Textarea label="Learning goals" value={f.learning_goals} onChange={(e) => set('learning_goals', e.target.value)} error={errs.learning_goals} maxChars={500} placeholder="e.g. Build a full-stack portfolio project in 3 months." />
          </>)}
          {step === 5 && (<>
            <div>
              <p className="mb-2 text-sm font-semibold">Languages you speak</p>
              <div className="flex flex-wrap gap-2">
                {languages.map((l) => (
                  <Chip key={l.id} active={f.languageIds.includes(l.id)}
                    onClick={() => set('languageIds', f.languageIds.includes(l.id) ? f.languageIds.filter((x) => x !== l.id) : [...f.languageIds, l.id])}>{l.name}</Chip>
                ))}
              </div>
              {errs.languageIds && <p className="mt-1 text-xs font-medium text-red-600">{errs.languageIds}</p>}
            </div>
            <div>
              <p className="mb-2 text-sm font-semibold">Learning preferences</p>
              <div className="flex flex-wrap gap-2">
                {(Object.keys(PREFERENCE_LABELS) as LearningPreference[]).map((k) => (
                  <Chip key={k} active={f.learning_preferences.includes(k)}
                    onClick={() => set('learning_preferences', f.learning_preferences.includes(k) ? f.learning_preferences.filter((x) => x !== k) : [...f.learning_preferences, k])}>{PREFERENCE_LABELS[k]}</Chip>
                ))}
              </div>
            </div>
          </>)}
        </div>

        {error && <div className="mt-6"><ErrorBox message={error} /></div>}
        <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5 sm:mt-10 sm:pt-6">
          <Button variant="secondary" icon={<ArrowLeft className="h-4 w-4" />} disabled={step === 1 || saving} onClick={() => setStep((s) => s - 1)}>Back</Button>
          <Button onClick={next} loading={saving}>{step === 5 ? 'Finish' : 'Next'} {!saving && <ArrowRight className="h-4 w-4" />}</Button>
        </div>
        <p className="mt-3 text-center text-xs text-mute">Your progress is saved after each step.</p>
      </div>
    </div>
  );
}
