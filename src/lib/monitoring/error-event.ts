import { APP_VERSION } from '@/config/app-version';

/**
 * Hlásenie serverovej chyby na súkromný webhook (CLAUDE.md, pravidlo 7). Obsahuje IBA tieto polia.
 * Text chyby, stack, hlavičky, skutočná adresa, IP ani ID používateľa sem nikdy nepatria.
 */
export type ErrorEvent = {
  /** Trieda chyby (`TypeError`) alebo náš kód (`data_export_failed`, `db_57014`). */
  error: string;
  /** Vzor adresy (`/discover/[id]`) alebo názov operácie (`chat.sendMessage`). */
  route: string;
  version: string;
  timestamp: string;
  /** Anonymný odtlačok chyby od Next.js – podľa neho sa chyba nájde v logoch Vercelu. */
  digest?: string;
};

const NAME = /^[A-Za-z][A-Za-z0-9_]{0,63}$/;
// Riadiace digesty Next.js obsahujú adresu (`NEXT_REDIRECT;replace;/…`), preto iba písmená a čísla.
const DIGEST = /^[A-Za-z0-9]{1,40}$/;
const STATIC_SEGMENT =
  /^(?:[a-z][a-zA-Z0-9.-]{0,39}|\[{1,2}(?:\.{3})?[A-Za-z]{1,20}\]{1,2}|\([a-z]{1,20}\))$/;

/** Názov chyby; správa sa nikdy nepoužije, môže obsahovať vstup používateľa. */
export function safeErrorName(error: unknown): string {
  const name = typeof error === 'string' ? error : error instanceof Error ? error.name : '';
  return NAME.test(name) ? name : 'Error';
}

/**
 * Vzor cesty bez údajov: odreže parametre a každý segment, ktorý nevyzerá ako pevná časť adresy
 * (UUID, číslo, e-mail…), nahradí `[x]`.
 */
export function safeRoute(route: string): string {
  const path = route.split(/[?#]/)[0] ?? '';
  const segments = path.split('/').filter(Boolean).slice(0, 10);
  const safe = segments.map((s) =>
    STATIC_SEGMENT.test(s) && !/[0-9a-f]{8}-[0-9a-f]{4}/i.test(s) ? s : '[x]',
  );
  return path.startsWith('/') ? `/${safe.join('/')}` : safe.join('/') || 'unknown';
}

export function buildErrorEvent(error: unknown, route: string, now = new Date()): ErrorEvent {
  const digest =
    typeof error === 'object' && error !== null && 'digest' in error ? String(error.digest) : '';
  return {
    error: safeErrorName(error),
    route: safeRoute(route),
    version: APP_VERSION,
    timestamp: now.toISOString(),
    ...(DIGEST.test(digest) ? { digest } : {}),
  };
}

/** Telo požiadavky podľa služby: Discord a Slack chcú text, ostatné dostanú čistý JSON. */
export function webhookBody(url: URL, event: ErrorEvent): string {
  const text = [
    `${event.error} · ${event.route}`,
    `v${event.version} · ${event.timestamp}`,
    ...(event.digest ? [`digest ${event.digest}`] : []),
  ].join('\n');
  if (url.hostname === 'discord.com' || url.hostname === 'discordapp.com') {
    return JSON.stringify({ content: text });
  }
  if (url.hostname === 'hooks.slack.com') return JSON.stringify({ text });
  return JSON.stringify(event);
}
