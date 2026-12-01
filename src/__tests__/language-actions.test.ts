import { beforeEach, describe, expect, it, vi } from 'vitest';

// Server Actions prepínača jazyka s falošnými cookies a Supabase klientom.
const cookieJar = new Map<string, { value: string; options?: Record<string, unknown> }>();
const profileUpdates: { values: Record<string, unknown>; id: unknown }[] = [];
const authUpdates: unknown[] = [];
let session: { sub: string; user_metadata?: Record<string, unknown> } | null = null;
let storedPreference: string | null = null;

vi.mock('server-only', () => ({}));
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => {
      const entry = cookieJar.get(name);
      return entry ? { name, value: entry.value } : undefined;
    },
    set: (name: string, value: string, options?: Record<string, unknown>) =>
      cookieJar.set(name, { value, options }),
  }),
}));
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: {
      getClaims: async () => ({ data: session ? { claims: session } : null }),
      updateUser: async (attrs: unknown) => {
        authUpdates.push(attrs);
        return { error: null };
      },
    },
    from: (table: string) => {
      expect(table).toBe('profiles');
      return {
        update: (values: Record<string, unknown>) => ({
          eq: async (_column: string, id: unknown) => {
            profileUpdates.push({ values, id });
            return { error: null };
          },
        }),
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({ data: { preferred_language: storedPreference } }),
          }),
        }),
      };
    },
  }),
}));

const { setLanguage, syncLanguageAfterSignIn } = await import('@/features/locale/actions');

beforeEach(() => {
  cookieJar.clear();
  profileUpdates.length = 0;
  authUpdates.length = 0;
  session = null;
  storedPreference = null;
});

describe('setLanguage', () => {
  it('odmietne nepodporovaný jazyk a nič neuloží', async () => {
    expect(await setLanguage('de')).toEqual({ ok: false, error: 'invalid_input' });
    expect(cookieJar.size).toBe(0);
  });

  it('neprihlásený: iba cookie (httpOnly, rok)', async () => {
    expect(await setLanguage('cs')).toEqual({ ok: true, data: undefined });
    const cookie = cookieJar.get('NEXT_LOCALE');
    expect(cookie?.value).toBe('cs');
    expect(cookie?.options).toMatchObject({ httpOnly: true, sameSite: 'lax', path: '/' });
    expect(profileUpdates).toEqual([]);
    expect(authUpdates).toEqual([]);
  });

  it('prihlásený: cookie + preferred_language vlastného profilu + jazyk e-mailov', async () => {
    session = { sub: 'user-a', user_metadata: { locale: 'sk' } };
    await setLanguage('cs');
    expect(cookieJar.get('NEXT_LOCALE')?.value).toBe('cs');
    expect(profileUpdates).toEqual([{ values: { preferred_language: 'cs' }, id: 'user-a' }]);
    expect(authUpdates).toEqual([{ data: { locale: 'cs' } }]);
  });

  it('jazyk e-mailov sa neprepisuje, keď už sedí', async () => {
    session = { sub: 'user-a', user_metadata: { locale: 'cs' } };
    await setLanguage('cs');
    expect(authUpdates).toEqual([]);
  });
});

describe('syncLanguageAfterSignIn', () => {
  it('jazyk z účtu prepíše cookie na novom zariadení', async () => {
    session = { sub: 'user-a' };
    storedPreference = 'cs';
    cookieJar.set('NEXT_LOCALE', { value: 'sk' });
    expect(await syncLanguageAfterSignIn()).toEqual({ ok: true, data: { changed: true } });
    expect(cookieJar.get('NEXT_LOCALE')?.value).toBe('cs');
    expect(profileUpdates).toEqual([]);
  });

  it('účet bez voľby prevezme ručnú voľbu zo zariadenia', async () => {
    session = { sub: 'user-a' };
    cookieJar.set('NEXT_LOCALE', { value: 'cs' });
    expect(await syncLanguageAfterSignIn()).toEqual({ ok: true, data: { changed: false } });
    expect(profileUpdates).toEqual([{ values: { preferred_language: 'cs' }, id: 'user-a' }]);
  });

  it('neprihlásený → chyba, nič sa nemení', async () => {
    expect(await syncLanguageAfterSignIn()).toEqual({ ok: false, error: 'not_authenticated' });
    expect(cookieJar.size).toBe(0);
  });
});
