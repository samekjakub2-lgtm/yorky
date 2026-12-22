import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const TOKEN = 'a'.repeat(64);
const query = vi.fn<() => Promise<{ error: { code: string } | null }>>();
const createAdminClient = vi.fn(() => ({
  from: () => ({ select: () => ({ limit: () => ({ abortSignal: query }) }) }),
}));
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient }));

const { GET } = await import('@/app/api/health/route');
const call = (authorization?: string) =>
  GET(
    new Request('http://localhost/api/health', {
      headers: authorization ? { authorization } : {},
    }),
  );

beforeEach(() => {
  vi.stubEnv('HEALTHCHECK_TOKEN', TOKEN);
  query.mockReset().mockResolvedValue({ error: null });
  createAdminClient.mockClear();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => vi.unstubAllEnvs());

describe('/api/health', () => {
  it('bez správneho tokenu 404 a žiadny dotaz do databázy', async () => {
    for (const header of [undefined, 'Bearer', TOKEN, `Bearer ${TOKEN}x`, 'Bearer undefined']) {
      expect((await call(header)).status).toBe(404);
    }
    expect(createAdminClient).not.toHaveBeenCalled();
  });

  it('bez nastaveného alebo s krátkym tokenom je vypnutý', async () => {
    vi.stubEnv('HEALTHCHECK_TOKEN', '');
    expect((await call('Bearer ')).status).toBe(404);
    vi.stubEnv('HEALTHCHECK_TOKEN', 'kratky');
    expect((await call('Bearer kratky')).status).toBe(404);
  });

  it('200 pri funkčnej databáze', async () => {
    const response = await call(`Bearer ${TOKEN}`);
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual({ status: 'ok' });
  });

  it('503 pri chybe, časovom limite aj chýbajúcom kľúči', async () => {
    query.mockResolvedValueOnce({ error: { code: '57014' } });
    expect((await call(`Bearer ${TOKEN}`)).status).toBe(503);
    query.mockRejectedValueOnce(new DOMException('x', 'TimeoutError'));
    expect((await call(`Bearer ${TOKEN}`)).status).toBe(503);
    createAdminClient.mockImplementationOnce(() => {
      throw new Error('Missing SUPABASE_SECRET_KEY');
    });
    const response = await call(`Bearer ${TOKEN}`);
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ status: 'unavailable' });
  });
});
