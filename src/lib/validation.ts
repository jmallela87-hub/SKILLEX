export type FieldErrors<T extends string = string> = Partial<Record<T, string>>;

export const USERNAME_RE = /^[a-z0-9_]{3,24}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validateEmail(v: string): string | undefined {
  if (!v.trim()) return 'Email is required.';
  if (!EMAIL_RE.test(v.trim())) return 'Enter a valid email address.';
}

export function validatePassword(v: string): string | undefined {
  if (!v) return 'Password is required.';
  if (v.length < 8) return 'Use at least 8 characters.';
  if (v.length > 72) return 'Use at most 72 characters.';
  if (!/[A-Za-z]/.test(v) || !/[0-9]/.test(v)) return 'Include at least one letter and one number.';
}

export function validateUsername(v: string): string | undefined {
  const u = v.trim().toLowerCase();
  if (!u) return 'Username is required.';
  if (!USERNAME_RE.test(u)) return '3–24 characters: lowercase letters, numbers or underscore.';
}

export function validateFullName(v: string): string | undefined {
  const n = v.trim();
  if (!n) return 'Full name is required.';
  if (n.length < 2) return 'Name is too short.';
  if (n.length > 80) return 'Name is too long (max 80).';
}

export function maxLen(v: string, n: number, label: string): string | undefined {
  if (v.trim().length > n) return `${label} must be at most ${n} characters.`;
}

/** City-level location only. Rejects anything that looks like a street address. */
export function validateCity(v: string): string | undefined {
  const c = v.trim();
  if (!c) return;
  if (c.length > 60) return 'Keep it to your city name (max 60).';
  if (/\d/.test(c) || /\b(street|st\.|road|rd\.|lane|flat|apt|house|no\.|block|sector|plot|floor)\b/i.test(c))
    return 'Enter only your city — never a street address.';
}

export function validateSkillName(v: string): string | undefined {
  const s = v.trim();
  if (!s) return 'Skill cannot be empty.';
  if (s.length > 60) return 'Skill name is too long.';
}

export function hasErrors(e: Record<string, string | undefined>): boolean {
  return Object.values(e).some(Boolean);
}
