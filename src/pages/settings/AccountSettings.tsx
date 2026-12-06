import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarDays, KeyRound, Lock, Mail, Trash2 } from 'lucide-react';
import { useMe } from '@/hooks/useAuth';
import { useToast } from '@/components/ui/Toast';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Field';
import { Button } from '@/components/ui/Button';
import { changePassword, issueRecoveryCodes, signIn } from '@/services/auth';
import { deleteMyAccount } from '@/services/account';
import { toMessage } from '@/lib/errors';
import { validatePassword } from '@/lib/validation';
import { longDate } from '@/lib/format';
import { SettingsHeader, SettingsRow, Pill } from './SettingsUI';

export default function AccountSettings() {
  const { user } = useMe();
  const [pw, setPw] = useState(false);
  const [del, setDel] = useState(false);
  const [recovery, setRecovery] = useState(false);
  return (
    <div className="max-w-3xl">
      <SettingsHeader title="Account" subtitle="Manage your account details." back="/settings" />
      <div className="space-y-3">
        <SettingsRow icon={<Mail className="h-8 w-8" strokeWidth={1.6} />} title="Email Address" text="Your registered email (cannot be changed)." right={<Pill><span className="break-all">{user.email}</span></Pill>} />
        <SettingsRow onClick={() => setPw(true)} icon={<Lock className="h-8 w-8" strokeWidth={1.6} />} title="Password" text="Change your account password." />
        <SettingsRow onClick={() => setRecovery(true)} icon={<KeyRound className="h-8 w-8" strokeWidth={1.6} />} title="Recovery Codes" text="Replace all existing codes after confirming your password." />
        <SettingsRow icon={<CalendarDays className="h-8 w-8" strokeWidth={1.6} />} title="Account Created" text="The date you joined SKILLEX." right={<Pill>{longDate(user.created_at)}</Pill>} />
        <SettingsRow onClick={() => setDel(true)} danger icon={<Trash2 className="h-8 w-8" strokeWidth={1.6} />} title="Delete Account" text="Permanently delete your SKILLEX account and data." />
      </div>
      <ChangePasswordModal open={pw} onClose={() => setPw(false)} />
      <RecoveryCodesModal open={recovery} onClose={() => setRecovery(false)} email={user.email ?? ''} />
      <DeleteAccountModal open={del} onClose={() => setDel(false)} />
    </div>
  );
}

function RecoveryCodesModal({ open, onClose, email }: { open: boolean; onClose: () => void; email: string }) {
  const [password, setPassword] = useState('');
  const [codes, setCodes] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setLoading(true); setError(null);
    try { const accessToken = await signIn(email, password); const next = await issueRecoveryCodes(true, accessToken); setCodes(next); }
    catch (e) { setError(toMessage(e)); }
    finally { setLoading(false); setPassword(''); }
  };
  return <Modal open={open} onClose={() => { setCodes(null); setError(null); onClose(); }} title={codes ? 'Save your new recovery codes' : 'Regenerate recovery codes'} width="max-w-md">
    {codes ? <><p className="text-sm text-neutral-700">Your previous codes are invalid. These five are shown once; store them securely.</p><ol className="my-5 grid gap-2 rounded-xl bg-soft p-4 font-mono sm:grid-cols-2">{codes.map((code) => <li key={code}>{code}</li>)}</ol><Button full onClick={() => { setCodes(null); onClose(); }}>I've saved these codes</Button></> :
      <form onSubmit={submit} className="space-y-4"><p className="text-sm text-neutral-700">Confirm your current password. Regeneration immediately invalidates every existing recovery code.</p><Input label="Current password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />{error && <p role="alert" className="text-sm text-red-600">{error}</p>}<Button type="submit" full loading={loading}>Verify and regenerate</Button></form>}
  </Modal>;
}

function ChangePasswordModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user } = useMe();
  const toast = useToast();
  const [f, setF] = useState({ current: '', next: '', confirm: '' });
  const [errs, setErrs] = useState<Record<string, string | undefined>>({});
  const [loading, setLoading] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const er = { current: f.current ? undefined : 'Enter your current password.', next: validatePassword(f.next) ?? (f.next === f.current ? 'Choose a different password.' : undefined), confirm: f.confirm === f.next ? undefined : 'Passwords do not match.' };
    setErrs(er); if (Object.values(er).some(Boolean)) return;
    setLoading(true);
    try { await changePassword(user.email ?? '', f.current, f.next); toast('Password updated'); setF({ current: '', next: '', confirm: '' }); onClose(); }
    catch (e) { setErrs({ current: toMessage(e) }); } finally { setLoading(false); }
  };
  return (
    <Modal open={open} onClose={onClose} title="Change Password" width="max-w-md">
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Input label="Current password" type="password" autoComplete="current-password" value={f.current} onChange={(e) => setF({ ...f, current: e.target.value })} error={errs.current} />
        <Input label="New password" type="password" autoComplete="new-password" value={f.next} onChange={(e) => setF({ ...f, next: e.target.value })} error={errs.next} hint="At least 8 characters with a letter and a number." />
        <Input label="Confirm new password" type="password" autoComplete="new-password" value={f.confirm} onChange={(e) => setF({ ...f, confirm: e.target.value })} error={errs.confirm} />
        <Button type="submit" full loading={loading}>Update Password</Button>
      </form>
    </Modal>
  );
}

function DeleteAccountModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user } = useMe();
  const toast = useToast();
  const navigate = useNavigate();
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(false);
  const confirm = async () => {
    setLoading(true);
    try { await deleteMyAccount(user.id); navigate('/', { replace: true }); toast('Your account was permanently deleted'); }
    catch (e) { toast(toMessage(e), 'error'); setLoading(false); }
  };
  return (
    <Modal open={open} onClose={onClose} title="Delete account permanently?" width="max-w-md">
      <p className="text-[15px] text-neutral-700">This deletes your profile, skills, requests, saved items, activity, profile picture, and projects/communities you own. Messages you sent stay in others' conversations but show as from a deleted user. <strong>This cannot be undone.</strong></p>
      <Input className="mt-5" label='Type DELETE to confirm' value={text} onChange={(e) => setText(e.target.value)} autoComplete="off" />
      <div className="mt-5 flex flex-col gap-2">
        <Button full disabled={text !== 'DELETE'} loading={loading} onClick={confirm} className="!border-red-600 !bg-red-600 hover:!bg-red-700">Delete my account</Button>
        <Button full variant="secondary" onClick={onClose} disabled={loading}>Cancel</Button>
      </div>
    </Modal>
  );
}
