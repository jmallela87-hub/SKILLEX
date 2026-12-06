import { Info, LogOut, ShieldCheck, User } from 'lucide-react';
import { ConfirmDialog } from '@/components/ui/Modal';
import { useLogout } from '@/hooks/useLogout';
import { SettingsHeader, SettingsRow } from './SettingsUI';

export default function Settings() {
  const logout = useLogout();
  return (
    <div className="mx-auto max-w-3xl pb-8">
      <SettingsHeader title="Settings" subtitle="Manage your SKILLEX account." />
      <div className="space-y-2.5 sm:space-y-3">
        <SettingsRow to="/settings/account" icon={<User className="h-8 w-8" strokeWidth={1.6} />} title="Account" text="Email • Password • Account Created • Delete Account" />
        <SettingsRow to="/settings/privacy" icon={<ShieldCheck className="h-8 w-8" strokeWidth={1.6} />} title="Privacy & Visibility" text="Profile Discovery • Location • Requests • Blocked Users" />
        <SettingsRow to="/settings/about" icon={<Info className="h-8 w-8" strokeWidth={1.6} />} title="About SKILLEX" text="Mission • Version • Guidelines • Terms • Privacy • Contact" />
        <SettingsRow onClick={logout.ask} danger icon={<LogOut className="h-8 w-8" strokeWidth={1.6} />} title="Log Out" text="Securely sign out from your account." />
      </div>
      <ConfirmDialog {...logout.dialogProps} />
    </div>
  );
}
