import { describe, expect, it } from 'vitest';
import { validateCity, validateEmail, validateFullName, validatePassword, validateUsername, validateSkillName, maxLen, hasErrors } from '@/lib/validation';

describe('validation', () => {
  it('email', () => {
    expect(validateEmail('')).toBeDefined();
    expect(validateEmail('a@b')).toBeDefined();
    expect(validateEmail('jagan@example.com')).toBeUndefined();
  });
  it('password: 8–72 chars with a letter and a digit', () => {
    expect(validatePassword('short1')).toMatch(/8/);
    expect(validatePassword('allletters')).toBeDefined();
    expect(validatePassword('12345678')).toBeDefined();
    expect(validatePassword('a'.repeat(72) + '1')).toBeDefined();
    expect(validatePassword('Passw0rdOk')).toBeUndefined();
  });
  it('username matches the database constraint', () => {
    expect(validateUsername('ab')).toBeDefined();
    expect(validateUsername('Has Space')).toBeDefined();
    expect(validateUsername('jagan-m')).toBeDefined();
    expect(validateUsername('jagan_m1')).toBeUndefined();
    expect(validateUsername('JaganM')).toBeUndefined(); // lower-cased before check
  });
  it('full name', () => {
    expect(validateFullName(' ')).toBeDefined();
    expect(validateFullName('J')).toBeDefined();
    expect(validateFullName('Jagan Mallela')).toBeUndefined();
  });
  it('city-only location rejects street addresses', () => {
    expect(validateCity('Tirupati')).toBeUndefined();
    expect(validateCity('')).toBeUndefined();
    expect(validateCity('12 MG Road')).toBeDefined();
    expect(validateCity('Flat 4, Gandhi Street')).toBeDefined();
  });
  it('misc', () => {
    expect(validateSkillName('   ')).toBeDefined();
    expect(maxLen('abcd', 3, 'Bio')).toMatch(/Bio/);
    expect(hasErrors({ a: undefined, b: 'x' })).toBe(true);
    expect(hasErrors({ a: undefined })).toBe(false);
  });
});
