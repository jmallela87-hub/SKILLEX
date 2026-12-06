/** Turn Supabase / Postgres errors into short, human messages. */
export function toMessage(err: unknown): string {
  if (!err) return 'Something went wrong.';
  if (typeof err === 'string') return err;
  const e = err as { message?: string; code?: string; status?: number };
  const msg = e.message ?? 'Something went wrong.';
  if (/Failed to fetch|NetworkError|fetch failed/i.test(msg)) return 'Network error — check your connection and try again.';
  if (/Invalid login credentials/i.test(msg)) return 'Incorrect email or password.';
  if (/Email not confirmed/i.test(msg)) return 'Please verify your email first — check your inbox for the confirmation link.';
  if (/User already registered/i.test(msg)) return 'An account with this email already exists. Try logging in.';
  if (/duplicate key.*username/i.test(msg)) return 'That username is already taken.';
  if (/row-level security/i.test(msg)) return 'You are not allowed to do that.';
  if (/JWT expired/i.test(msg)) return 'Your session expired. Please log in again.';
  return msg;
}

export class AppError extends Error {}

export function unwrap<T>(res: { data: T; error: unknown }): T {
  if (res.error) throw new AppError(toMessage(res.error));
  return res.data;
}
