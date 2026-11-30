import { describe, expect, it } from 'vitest';

import { isPasswordSet, PasswordSchema } from '@/features/auth/password';

describe('PasswordSchema', () => {
  it('vyžaduje aspoň 8 znakov', () => {
    expect(PasswordSchema.safeParse('1234567').success).toBe(false);
    expect(PasswordSchema.safeParse('12345678').success).toBe(true);
  });

  it('odmietne heslo dlhšie ako 72 bajtov (limit bcrypt)', () => {
    expect(PasswordSchema.safeParse('a'.repeat(72)).success).toBe(true);
    expect(PasswordSchema.safeParse('a'.repeat(73)).success).toBe(false);
    // „ž“ má v UTF-8 2 bajty
    expect(PasswordSchema.safeParse('ž'.repeat(37)).success).toBe(false);
  });
});

describe('isPasswordSet', () => {
  it('je true iba pri príznaku true', () => {
    expect(isPasswordSet({ password_set: true })).toBe(true);
    expect(isPasswordSet({ password_set: 'true' })).toBe(false);
    expect(isPasswordSet({})).toBe(false);
    expect(isPasswordSet(undefined)).toBe(false);
    expect(isPasswordSet(null)).toBe(false);
  });
});
