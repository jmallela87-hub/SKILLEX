import { useEffect, useState } from 'react';
import { BadgeCheck, ShieldCheck } from 'lucide-react';
import { Card, Chip } from '@/components/ui/Misc';
import { getProfileVerifiedSkills, type VerifiedSkill } from '@/services/exchanges';

export function VerifiedSkills({ profileId, hideWhenEmpty = false }: { profileId: string; hideWhenEmpty?: boolean }) {
  const [skills, setSkills] = useState<VerifiedSkill[] | null>(null);
  useEffect(() => {
    let active = true;
    getProfileVerifiedSkills(profileId).then((rows) => { if (active) setSkills(rows); })
      .catch(() => { if (active) setSkills([]); });
    return () => { active = false; };
  }, [profileId]);

  if (hideWhenEmpty && skills?.length === 0) return null;

  return (
    <Card className="p-4 sm:p-5">
      <div className="mb-4 flex items-center gap-3 border-b border-line pb-4">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700"><ShieldCheck className="h-5 w-5" /></span>
        <div><p className="text-xs font-bold uppercase tracking-[0.16em] text-mute">Earned through completed exchanges</p><h2 className="mt-0.5 text-xl font-extrabold tracking-tight">Verified skills</h2></div>
      </div>
      {skills === null ? <p className="text-sm text-mute">Loading verified skills…</p>
        : skills.length === 0 ? <p className="text-sm text-mute">Skills are verified when both people confirm a completed exchange.</p>
          : <div className="flex flex-wrap gap-2">
            {skills.map((skill) => <span key={skill.skill_id} title={`Confirmed in ${skill.verification_count} completed exchange${skill.verification_count === 1 ? '' : 's'}`}>
              <Chip size="sm"><BadgeCheck className="mr-1.5 inline h-4 w-4 text-emerald-700" />{skill.skill_name}<span className="ml-1.5 text-xs text-mute">×{skill.verification_count}</span></Chip>
            </span>)}
          </div>}
    </Card>
  );
}
