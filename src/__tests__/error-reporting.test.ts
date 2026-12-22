import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { APP_VERSION } from '@/config/app-version';
import { buildErrorEvent, safeRoute, webhookBody } from '@/lib/monitoring/error-event';

vi.mock('server-only', () => ({}));
vi.mock('next/server', () => ({
  after: (task: () => Promise<void>) => void task(),
}));

const HOOK = 'https://hook.example.test/tajna-cesta';
const USER_ID = '3f0c1a52-8f1e-4c7b-9b55-0d6f0a7e1c11';
const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.resetModules();
  fetchMock.mockReset().mockResolvedValue(new Response(null, { status: 204 }));
  vi.stubGlobal('fetch', fetchMock);
  vi.stubEnv('ERROR_WEBHOOK_URL', HOOK);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const sentBody = (call = 0) => String(fetchMock.mock.calls[call]?.[1]?.body);

describe('anonymné hlásenie chýb', () => {
  it('onRequestError pošle iba povolené polia, nič z požiadavky ani z textu chyby', async () => {
    const { onRequestError } = await import('@/instrumentation');
    const error = Object.assign(new TypeError(`jano@example.sk ${USER_ID} 10.1.2.3`), {
      digest: '1234567890',
    });
    await onRequestError(
      error,
      {
        path: `/discover/${USER_ID}?email=jano@example.sk`,
        method: 'POST',
        headers: { cookie: 'sb-token=abc', 'x-forwarded-for': '10.1.2.3' },
      },
      {
        routerKind: 'App Router',
        routePath: '/discover/[id]',
        routeType: 'render',
        renderSource: 'react-server-components',
        revalidateReason: undefined,
      },
    );
    expect(fetchMock).toHaveBeenCalledOnce();
    const body = JSON.parse(sentBody()) as Record<string, string>;
    expect(Object.keys(body).sort()).toEqual(['digest', 'error', 'route', 'timestamp', 'version']);
    expect(body).toMatchObject({
      error: 'TypeError',
      route: '/discover/[id]',
      version: APP_VERSION,
      digest: '1234567890',
    });
    for (const secret of ['jano', USER_ID, '10.1.2.3', 'sb-token']) {
      expect(sentBody()).not.toContain(secret);
    }
  });

  it('z cesty odstráni parametre a všetko, čo nie je pevná časť adresy', () => {
    expect(safeRoute(`/chat/${USER_ID}?x=1#t=kluc`)).toBe('/chat/[x]');
    expect(safeRoute('/a/jano@example.sk/42')).toBe('/a/[x]/[x]');
    expect(safeRoute('/(app)/discover/[id]/page')).toBe('/(app)/discover/[id]/page');
    expect(safeRoute('/serwist/[path]')).toBe('/serwist/[path]');
    expect(safeRoute('chat.sendMessage')).toBe('chat.sendMessage');
  });

  it('digest s adresou a zvláštny názov chyby neprejdú', () => {
    const error = Object.assign(new Error('x'), {
      name: 'jano@example.sk',
      digest: 'NEXT_REDIRECT;replace;/chat/abc;307;',
    });
    const event = buildErrorEvent(error, '/x');
    expect(event.error).toBe('Error');
    expect(event).not.toHaveProperty('digest');
  });

  it('Discord a Slack dostanú text, ostatné JSON', () => {
    const event = buildErrorEvent(new RangeError('x'), '/x');
    const parse = (url: string) =>
      JSON.parse(webhookBody(new URL(url), event)) as Record<string, unknown>;
    expect(Object.keys(parse('https://discord.com/api/webhooks/1/x'))).toEqual(['content']);
    expect(Object.keys(parse('https://hooks.slack.com/services/x'))).toEqual(['text']);
    expect(parse(HOOK)).toEqual(event);
  });

  it('rovnakú chybu neposiela dokola', async () => {
    const { sendErrorReport } = await import('@/lib/monitoring/report-error');
    await sendErrorReport(new Error('a'), '/x');
    await sendErrorReport(new Error('b'), '/x');
    await sendErrorReport(new Error('c'), '/y');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('nedostupný webhook nič nezhodí a do logu nedá adresu', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    fetchMock.mockRejectedValue(new TypeError(`fetch failed ${HOOK}`));
    const { sendErrorReport } = await import('@/lib/monitoring/report-error');
    await expect(sendErrorReport(new Error('a'), '/x')).resolves.toBeUndefined();
    expect(JSON.stringify(log.mock.calls)).not.toContain('hook.example');
  });

  it.each(['', 'http://hook.example.test/x', 'nie-url'])(
    'bez platnej https adresy (%s) nič',
    async (url) => {
      vi.stubEnv('ERROR_WEBHOOK_URL', url);
      const { sendErrorReport } = await import('@/lib/monitoring/report-error');
      await sendErrorReport(new Error('a'), '/x');
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );
});

describe('fromDbError', () => {
  it('ohlási iba pády databázy, nie očakávané odpovede', async () => {
    const { fromDbError } = await import('@/lib/db-error');
    for (const code of ['P0429', '42501', '22023', '23514', '23505', 'P0002', 'PGRST116']) {
      fromDbError({ code }, 'chat.sendMessage');
    }
    fromDbError(null, 'chat.sendMessage');
    expect(fetchMock).not.toHaveBeenCalled();

    expect(fromDbError({ code: '57014' }, 'chat.sendMessage')).toBe('generic');
    expect(fromDbError({ code: '' }, 'chat.sendMessage')).toBe('generic');
    fromDbError({ code: 'PGRST002' }, 'chat.sendMessage');
    const names = fetchMock.mock.calls.map(
      (_, i) => (JSON.parse(sentBody(i)) as { error: string }).error,
    );
    expect(names).toEqual(['db_57014', 'db_unreachable', 'db_PGRST002']);
  });
});
