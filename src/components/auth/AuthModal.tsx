import { useEffect, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, MailCheck, X } from 'lucide-react';
import { Input } from '@/components/ui/Field';
import { Button } from '@/components/ui/Button';
import { LogoMark } from '@/components/ui/Logo';
import { signIn, signUp, resendVerification, issueRecoveryCodes, recoverWithCode } from '@/services/auth';
import { toMessage } from '@/lib/errors';
import { hasErrors, validateEmail, validateFullName, validatePassword, validateUsername, type FieldErrors } from '@/lib/validation';
import { isSupabaseConfigured, NOT_CONFIGURED_MESSAGE } from '@/lib/supabase';

export type AuthMode = 'signup' | 'login';

export function AuthModal({ open, mode, onMode, onClose }: { open: boolean; mode: AuthMode; onMode: (m: AuthMode) => void; onClose: () => void }) {
  const navigate = useNavigate();
  const [form, setForm] = useState({ fullName: '', username: '', email: '', password: '' });
  const [errors, setErrors] = useState<FieldErrors<keyof typeof form>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [verifyEmail, setVerifyEmail] = useState<string | null>(null);
  const [resent, setResent] = useState(false);
  const [forgot, setForgot] = useState(false);
  const [recoveryCode, setRecoveryCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [codes, setCodes] = useState<string[] | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, [open, onClose]);

  useEffect(() => { setErrors({}); setFormError(null); }, [mode]);

  if (!open) return null;

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm((f) => ({ ...f, [k]: k === 'username' ? e.target.value.toLowerCase() : e.target.value }));
    setErrors((er) => ({ ...er, [k]: undefined }));
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    const errs: FieldErrors<keyof typeof form> = mode === 'signup'
      ? { fullName: validateFullName(form.fullName), username: validateUsername(form.username), email: validateEmail(form.email), password: validatePassword(form.password) }
      : { email: validateEmail(form.email), password: form.password ? undefined : 'Password is required.' };
    setErrors(errs);
    if (hasErrors(errs)) return;
    if (!isSupabaseConfigured) { setFormError(NOT_CONFIGURED_MESSAGE); return; }
    setLoading(true);
    try {
      if (mode === 'signup') {
        const { needsVerification } = await signUp(form);
        if (needsVerification) { setVerifyEmail(form.email.trim()); return; }
        const issued = await issueRecoveryCodes();
        if (issued.length) { setCodes(issued); return; }
        onClose(); navigate('/onboarding');
      } else {
        await signIn(form.email, form.password);
        onClose(); navigate('/home'); // route guard redirects to onboarding if incomplete
      }
    } catch (err) {
      setFormError(toMessage(err));
    } finally {
      setLoading(false);
      setForm((f) => ({ ...f, password: '' }));
    }
  }

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-0 sm:p-6" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-label={mode === 'signup' ? 'Create your SKILLEX account' : 'Log in to SKILLEX'}
        className="relative flex h-full w-full max-w-[1060px] overflow-hidden bg-white shadow-pop sm:h-auto sm:min-h-[620px] sm:rounded-[28px]">
        {/* Black brand panel with slanted edge */}
        <div className="relative hidden w-[44%] shrink-0 bg-ink text-white md:block" style={{ clipPath: 'polygon(0 0, 100% 0, 78% 100%, 0 100%)' }}>
          <div className="px-14 py-16">
            <div className="flex items-center gap-2 text-[26px] font-extrabold tracking-tight"><LogoMark className="h-8 w-8" inverted />SKILLEX</div>
            <h2 className="mt-20 text-[44px] font-extrabold leading-[1.08] tracking-tight">{mode === 'signup' ? <>Join the<br />SKILLEX<br />Community.</> : <>Welcome<br />back to<br />SKILLEX.</>}</h2>
            <span className="mt-8 block h-[3px] w-16 bg-white" />
            <ul className="mt-10 space-y-4 text-[19px]">
              <li>Learn new skills.</li><li>Share your knowledge.</li><li>Collaborate on projects.</li><li>Grow together.</li>
            </ul>
          </div>
        </div>

        {/* Form side */}
        <div className="relative flex flex-1 flex-col justify-center overflow-y-auto px-6 py-14 sm:px-12 md:-ml-[9%] md:pl-[11%]">
          <button onClick={onClose} aria-label="Close" className="absolute right-5 top-5 rounded-lg p-1.5 hover:bg-soft"><X className="h-6 w-6" /></button>

          {codes ? (
            <div className="mx-auto max-w-md text-center">
              <h3 className="text-3xl font-extrabold">Save your recovery codes</h3>
              <p className="mt-3 text-neutral-700">These five codes are shown once. Store them somewhere safe. Each code works one time and has no expiry.</p>
              <ol className="my-6 grid grid-cols-1 gap-2 rounded-xl bg-soft p-4 font-mono text-lg sm:grid-cols-2">{codes.map((code) => <li key={code}>{code}</li>)}</ol>
              <Button full onClick={() => { setCodes(null); onClose(); navigate('/onboarding'); }}>I've saved these codes</Button>
            </div>
          ) : verifyEmail ? (
            <div className="mx-auto max-w-md text-center">
              <MailCheck className="mx-auto h-12 w-12" strokeWidth={1.5} />
              <h3 className="mt-4 text-3xl font-extrabold tracking-tight">Check your email</h3>
              <p className="mt-3 text-neutral-700">We sent a confirmation link to <strong>{verifyEmail}</strong>. Open it to verify your account — you'll come back here to finish setting up your profile.</p>
              <div className="mt-6 flex flex-col gap-2">
                <Button variant="secondary" disabled={resent} onClick={async () => {
                  try { await resendVerification(verifyEmail); setResent(true); } catch (e) { setFormError(toMessage(e)); }
                }}>{resent ? 'Email sent again' : 'Resend email'}</Button>
                <Button variant="ghost" onClick={() => { setVerifyEmail(null); onMode('login'); }}>I've verified — log in</Button>
              </div>
              {formError && <p role="alert" className="mt-3 text-sm text-red-600">{formError}</p>}
            </div>
          ) : forgot ? (
            <div className="mx-auto w-full max-w-[520px]">
              <h3 className="text-center text-3xl font-extrabold">Recover your account</h3>
              <p className="mt-2 text-center text-neutral-700">Enter your registered email, one unused recovery code, and a new password. The response will be the same whether or not the details match.</p>
              <form className="mt-6 space-y-4" onSubmit={async (e) => { e.preventDefault(); const passwordError = validatePassword(newPassword); if (passwordError) { setFormError(passwordError); return; } setLoading(true); setFormError(null); try { await recoverWithCode(form.email, recoveryCode, newPassword); setFormError('If the details are valid, your password has been updated. You can now log in.'); setForgot(false); setRecoveryCode(''); setNewPassword(''); } catch (err) { setFormError(toMessage(err)); } finally { setLoading(false); } }}>
                <Input aria-label="Registered email" type="email" placeholder="Registered email" value={form.email} onChange={set('email')} />
                <Input aria-label="Recovery code" placeholder="Recovery code" autoComplete="off" value={recoveryCode} onChange={(e) => setRecoveryCode(e.target.value)} />
                <Input aria-label="New password" type="password" placeholder="New password" autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
                {formError && <p role="status" className="rounded-xl bg-soft px-4 py-3 text-sm">{formError}</p>}
                <Button type="submit" full loading={loading}>Reset password</Button>
                <Button variant="ghost" full onClick={() => { setForgot(false); setFormError(null); }}>Back to login</Button>
              </form>
            </div>
          ) : (
            <div className="mx-auto w-full max-w-[520px]">
              {/* Sliding toggle */}
              <div className="relative mx-auto grid w-[300px] max-w-full grid-cols-2 rounded-full border-2 border-ink p-0.5" role="tablist">
                <span className={`absolute inset-y-0.5 left-0.5 w-[calc(50%-2px)] rounded-full bg-ink transition-transform duration-300 ${mode === 'login' ? 'translate-x-full' : ''}`} aria-hidden="true" />
                {(['signup', 'login'] as const).map((m) => (
                  <button key={m} role="tab" aria-selected={mode === m} onClick={() => onMode(m)}
                    className={`relative z-10 h-11 rounded-full text-[17px] font-bold transition-colors ${mode === m ? 'text-white' : 'text-ink'}`}>
                    {m === 'signup' ? 'Sign Up' : 'Login'}
                  </button>
                ))}
              </div>

              <div key={mode} className="animate-[slidein_.3s_ease-out]">
                <h3 className="mt-10 text-center text-[28px] font-extrabold leading-tight tracking-tight sm:text-[32px]">
                  {mode === 'signup' ? 'Create Your SKILLEX Account' : 'Log In to SKILLEX'}
                </h3>
                <p className="mt-2 text-center text-[17px] text-neutral-700">{mode === 'signup' ? 'Start learning, sharing and building together.' : 'Pick up where you left off.'}</p>

                <form onSubmit={submit} noValidate className="mt-8 space-y-4">
                  {mode === 'signup' && (
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Input aria-label="Full Name" placeholder="Full Name" autoComplete="name" value={form.fullName} onChange={set('fullName')} error={errors.fullName} maxLength={80} />
                      <Input aria-label="Username" placeholder="Username" autoComplete="username" value={form.username} onChange={set('username')} error={errors.username} maxLength={24} />
                    </div>
                  )}
                  <Input aria-label="Email Address" type="email" placeholder="Email Address" autoComplete="email" value={form.email} onChange={set('email')} error={errors.email} />
                  <Input aria-label={mode === 'signup' ? 'Create Password' : 'Password'} type="password" placeholder={mode === 'signup' ? 'Create Password' : 'Password'}
                    autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} value={form.password} onChange={set('password')} error={errors.password}
                    hint={mode === 'signup' ? 'At least 8 characters with a letter and a number.' : undefined} />
                  {formError && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{formError}</p>}
                  {mode === 'login' && <button type="button" onClick={() => { setForgot(true); setFormError(null); }} className="text-sm font-semibold underline">Forgot password?</button>}
                  <Button type="submit" size="lg" full loading={loading} className="!mt-6 !h-14 !rounded-2xl text-[17px]">
                    {mode === 'signup' ? 'Create Account' : 'Log In'} {!loading && <ArrowRight className="h-5 w-5" />}
                  </Button>
                </form>
                <p className="mt-7 text-center text-[17px]">
                  {mode === 'signup' ? 'Already have an account?' : 'New to SKILLEX?'}{' '}
                  <button onClick={() => onMode(mode === 'signup' ? 'login' : 'signup')} className="ml-1 font-bold underline underline-offset-4">{mode === 'signup' ? 'Login' : 'Sign Up'}</button>
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>, document.body);
}
