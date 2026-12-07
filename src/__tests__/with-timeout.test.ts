import { afterEach, describe, expect, it, vi } from 'vitest';

import { withTimeout } from '@/lib/with-timeout';

describe('withTimeout', () => {
  afterEach(() => vi.useRealTimers());

  it('vráti výsledok, ak príde včas', async () => {
    await expect(withTimeout(Promise.resolve(42), 1000)).resolves.toBe(42);
  });

  it('prepustí pôvodnú chybu', async () => {
    await expect(withTimeout(Promise.reject(new Error('denied')), 1000)).rejects.toThrow('denied');
  });

  it('odmietne zaseknutú promise po limite', async () => {
    vi.useFakeTimers();
    const pending = withTimeout(new Promise<never>(() => undefined), 15_000);
    const assertion = expect(pending).rejects.toThrow('timeout');
    await vi.advanceTimersByTimeAsync(15_000);
    await assertion;
  });
});
