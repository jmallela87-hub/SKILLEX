import { supabase, isSupabaseConfigured, NOT_CONFIGURED_MESSAGE } from '@/lib/supabase';
import { AppError, toMessage } from '@/lib/errors';

function ensureConfigured() {
  if (!isSupabaseConfigured) throw new AppError(NOT_CONFIGURED_MESSAGE);
}

export async function isUsernameAvailable(username: string): Promise<boolean> {
  ensureConfigured();
  const { data, error } = await supabase.rpc('is_username_available', { p_username: username.toLowerCase() });
  if (error) throw new AppError(toMessage(error));
  return data === true;
}

export interface SignUpInput { fullName: string; username: string; email: string; password: string }

async function edgeFunctionError(error: unknown): Promise<AppError> {
  const response = (error as { context?: Response } | null)?.context;
  if (response && typeof response.clone === 'function') {
    const body = await response.clone().json().catch(() => null) as { error?: unknown; message?: unknown } | null;
    if (typeof body?.error === 'string') return new AppError(body.error);
    if (typeof body?.message === 'string') return new AppError(body.message);
  }
  return new AppError(toMessage(error));
}

/** Returns `needsVerification: true` when Supabase requires email confirmation. */
export async function signUp(input: SignUpInput): Promise<{ needsVerification: boolean }> {
  ensureConfigured();
  if (!(await isUsernameAvailable(input.username))) throw new AppError('That username is already taken.');
  const { data, error } = await supabase.auth.signUp({
    email: input.email.trim(),
    password: input.password,
    options: {
      data: { full_name: input.fullName.trim(), username: input.username.trim().toLowerCase() },
      emailRedirectTo: `${window.location.origin}/auth/callback`,
    },
  });
  if (error) throw new AppError(toMessage(error));
  // Supabase returns a user with empty identities when the email is already registered
  // (to avoid account enumeration). Treat it as "check your email / try login".
  if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0)
    throw new AppError('An account with this email already exists. Try logging in.');
  return { needsVerification: !data.session };
}

export async function issueRecoveryCodes(regenerate = false, accessToken?: string): Promise<string[]> {
  ensureConfigured();
  // Use the token returned by fresh password sign-in when available. This
  // guarantees the function sees the new authentication time immediately.
  const sessionResult = accessToken ? null : await supabase.auth.getSession();
  if (sessionResult?.error) throw new AppError(toMessage(sessionResult.error));
  const token = accessToken ?? sessionResult?.data.session?.access_token;
  if (!token) throw new AppError('Your session expired. Please sign in again.');
  const { data, error } = await supabase.functions.invoke('recovery-codes', {
    headers: { Authorization: `Bearer ${token}` },
    body: { action: regenerate ? 'regenerate' : 'issue' },
  });
  if (error) throw await edgeFunctionError(error);
  return data?.codes ?? [];
}

export async function recoverWithCode(email: string, code: string, password: string): Promise<void> {
  const { error } = await supabase.functions.invoke('recovery-codes', { body: { action: 'recover', email, code, password } });
  if (error) throw await edgeFunctionError(error);
}

export async function signIn(email: string, password: string) {
  ensureConfigured();
  const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw new AppError(toMessage(error));
  if (!data.session?.access_token) throw new AppError('Sign-in did not return an active session. Please try again.');
  return data.session.access_token;
}

export async function resendVerification(email: string) {
  ensureConfigured();
  const { error } = await supabase.auth.resend({
    type: 'signup', email: email.trim(),
    options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
  });
  if (error) throw new AppError(toMessage(error));
}

export async function signOut() {
  const { error } = await supabase.auth.signOut();
  if (error) throw new AppError(toMessage(error));
}

/** Re-verifies the current password before setting a new one. */
export async function changePassword(email: string, currentPassword: string, newPassword: string) {
  ensureConfigured();
  const verify = await supabase.auth.signInWithPassword({ email, password: currentPassword });
  if (verify.error) throw new AppError('Current password is incorrect.');
  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) throw new AppError(toMessage(error));
}
