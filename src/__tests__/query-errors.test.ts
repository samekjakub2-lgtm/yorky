import { describe, expect, it } from 'vitest';

import { isRateLimited, retryUnlessRateLimited } from '@/lib/query-errors';

describe('limity pri čítaní', () => {
  it('rozpozná iba kód P0429', () => {
    expect(isRateLimited({ code: 'P0429' })).toBe(true);
    expect(isRateLimited({ code: '42501' })).toBe(false);
    expect(isRateLimited(new Error('x'))).toBe(false);
    expect(isRateLimited(null)).toBe(false);
  });

  it('inú chybu skúsi ešte raz, limit nikdy', () => {
    expect(retryUnlessRateLimited(0, new Error('x'))).toBe(true);
    expect(retryUnlessRateLimited(1, new Error('x'))).toBe(false);
    expect(retryUnlessRateLimited(0, { code: 'P0429' })).toBe(false);
  });
});
