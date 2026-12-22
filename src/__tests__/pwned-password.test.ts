import { createHash } from 'node:crypto';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const auth = {
  updateUser: vi.fn<(attrs: unknown) => Promise<{ error: { code?: string } | null }>>(async () => ({
    error: null,
  })),
  refreshSession: vi.fn(async () => ({ error: null })),
};
let userId: string | null = 'user-a';
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({ auth }),
  getUserId: async () => userId,
}));

const { isPasswordLeaked } = await import('@/features/auth/pwned-password');
const { setPassword } = await import('@/features/auth/actions');

const PASSWORD = 'tajne-heslo-123';
const HASH = createHash('sha1').update(PASSWORD).digest('hex').toUpperCase();
const fetchMock = vi.fn<typeof fetch>();
const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);

const respond = (body: string, status = 200) =>
  fetchMock.mockResolvedValue(new Response(body, { status }));

beforeEach(() => {
  userId = 'user-a';
  vi.clearAllMocks();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe('isPasswordLeaked', () => {
  it('pošle iba 5 znakov hashu, nikdy heslo ani celý hash', async () => {
    respond(`${HASH.slice(5)}:42\r\n`);
    expect(await isPasswordLeaked(PASSWORD)).toBe(true);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe(`https://api.pwnedpasswords.com/range/${HASH.slice(0, 5)}`);
    const sent = JSON.stringify([url, init]);
    expect(sent).not.toContain(PASSWORD);
    expect(sent.toUpperCase()).not.toContain(HASH.slice(5));
  });

  it('iné hashe a doplnené riadky s počtom 0 heslo neoznačia', async () => {
    respond(`${'0'.repeat(35)}:9\r\n${HASH.slice(5)}:0\r\n`);
    expect(await isPasswordLeaked(PASSWORD)).toBe(false);
  });

  it('chyba služby neblokuje a zaloguje iba stavový kód', async () => {
    respond('', 503);
    expect(await isPasswordLeaked(PASSWORD)).toBe(false);
    expect(log.mock.calls).toEqual([['pwned_password_check_failed', 503]]);
  });

  it('po 2 sekundách prestane čakať a nezaloguje nič o hesle', async () => {
    fetchMock.mockImplementation(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
        }),
    );
    const start = Date.now();
    expect(await isPasswordLeaked(PASSWORD)).toBe(false);
    expect(Date.now() - start).toBeGreaterThanOrEqual(1_900);
    expect(Date.now() - start).toBeLessThan(4_000);
    expect(log.mock.calls).toEqual([['pwned_password_check_failed', 'TimeoutError']]);
  });
});

describe('setPassword', () => {
  it('uniknuté heslo neuloží', async () => {
    respond(`${HASH.slice(5)}:1`);
    expect(await setPassword(PASSWORD)).toEqual({ ok: false, code: 'leaked_password' });
    expect(auth.updateUser).not.toHaveBeenCalled();
  });

  it('bezpečné heslo uloží s príznakom a obnoví reláciu', async () => {
    respond('');
    expect(await setPassword(PASSWORD)).toEqual({ ok: true });
    expect(auth.updateUser).toHaveBeenCalledWith({
      password: PASSWORD,
      data: { password_set: true },
    });
    expect(auth.refreshSession).toHaveBeenCalledOnce();
  });

  it('pri výpadku kontroly heslo uloží', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));
    expect(await setPassword(PASSWORD)).toEqual({ ok: true });
  });

  it('krátke heslo a neprihláseného odmietne bez volania služby', async () => {
    expect(await setPassword('kratke')).toEqual({ ok: false, code: 'weak_password' });
    userId = null;
    expect(await setPassword(PASSWORD)).toEqual({ ok: false, code: 'session_not_found' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('vráti kód chyby zo Supabase Auth', async () => {
    respond('');
    auth.updateUser.mockResolvedValueOnce({ error: { code: 'same_password' } });
    expect(await setPassword(PASSWORD)).toEqual({ ok: false, code: 'same_password' });
  });
});
