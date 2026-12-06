import { describe, expect, it } from 'vitest';
import { initials, timeAgo, dayLabel, listTime } from '@/lib/format';
import { toMessage } from '@/lib/errors';

describe('format', () => {
  it('initials', () => {
    expect(initials('Jagan Mallela')).toBe('JM');
    expect(initials('ravi')).toBe('R');
    expect(initials('')).toBe('?');
  });
  it('timeAgo', () => {
    const now = Date.parse('2026-11-28T12:00:00Z');
    expect(timeAgo('2026-11-28T11:59:50Z', now)).toBe('just now');
    expect(timeAgo('2026-11-28T10:00:00Z', now)).toBe('2h ago');
    expect(timeAgo('2026-11-26T12:00:00Z', now)).toBe('2d ago');
  });
  it('day labels', () => {
    const now = new Date('2026-11-28T12:00:00');
    expect(dayLabel('2026-11-28T08:00:00', now)).toBe('Today');
    expect(dayLabel('2026-11-27T08:00:00', now)).toBe('Yesterday');
    expect(listTime('2026-11-27T08:00:00', now)).toBe('Yesterday');
  });
});

describe('errors', () => {
  it('maps Supabase errors to friendly text', () => {
    expect(toMessage({ message: 'Invalid login credentials' })).toBe('Incorrect email or password.');
    expect(toMessage({ message: 'TypeError: Failed to fetch' })).toMatch(/Network error/);
    expect(toMessage({ message: 'new row violates row-level security policy' })).toBe('You are not allowed to do that.');
  });
});
