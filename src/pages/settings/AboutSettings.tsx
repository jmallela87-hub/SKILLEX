import { Code2, FileText, Headphones, ShieldCheck, Target, Users } from 'lucide-react';
import { APP_VERSION } from '@/lib/content';
import { SettingsHeader, SettingsRow, Pill } from './SettingsUI';

export default function AboutSettings() {
  return (
    <div className="max-w-3xl">
      <SettingsHeader title="About SKILLEX" subtitle="Learn more about SKILLEX, our mission and policies." back="/settings" />
      <div className="space-y-3">
        <SettingsRow to="/settings/about/mission" icon={<Target className="h-7 w-7" strokeWidth={1.6} />} title="Our Mission" text="Why we built SKILLEX." />
        <SettingsRow icon={<Code2 className="h-7 w-7" strokeWidth={1.6} />} title="App Version" text="Current version of SKILLEX." right={<Pill>{APP_VERSION}</Pill>} />
        <SettingsRow to="/settings/about/guidelines" icon={<Users className="h-7 w-7" strokeWidth={1.6} />} title="Community Guidelines" text="Rules and expectations for all users." />
        <SettingsRow to="/settings/about/terms" icon={<FileText className="h-7 w-7" strokeWidth={1.6} />} title="Terms & Conditions" text="Platform terms of use." />
        <SettingsRow to="/settings/about/privacy" icon={<ShieldCheck className="h-7 w-7" strokeWidth={1.6} />} title="Privacy Policy" text="How we collect, use and protect your data." />
        <SettingsRow to="/settings/about/contact" icon={<Headphones className="h-7 w-7" strokeWidth={1.6} />} title="Contact Us" text="Get support or reach out to our team." />
      </div>
    </div>
  );
}
