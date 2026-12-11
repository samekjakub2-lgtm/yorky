import { describe, expect, it } from 'vitest';

import { hasAuthCookie } from '@/lib/auth-cookie';

describe('hasAuthCookie', () => {
  it('rozpozná cookie relácie Supabase aj po častiach', () => {
    expect(hasAuthCookie('sb-abc-auth-token=base64-xyz')).toBe(true);
    expect(hasAuthCookie('NEXT_LOCALE=sk; sb-abc-auth-token.0=base64-xyz')).toBe(true);
  });

  it('bez relácie vráti false', () => {
    expect(hasAuthCookie('')).toBe(false);
    expect(hasAuthCookie('NEXT_LOCALE=sk; yorky_theme=dark')).toBe(false);
    expect(hasAuthCookie('sb-abc-auth-token=')).toBe(false);
    expect(hasAuthCookie('sb-abc-auth-token-code-verifier=x')).toBe(false);
  });
});
