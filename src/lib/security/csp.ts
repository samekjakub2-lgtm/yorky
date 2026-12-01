/**
 * Content-Security-Policy (CLAUDE.md – Ďalšie pravidlá súkromia a bezpečnosti).
 *
 * Prísna politika s nonce pre každú požiadavku: `src/proxy.ts` ju nastaví do hlavičiek
 * požiadavky (Next.js z nej pri renderi vytiahne nonce a pridá ho k svojim skriptom
 * a inline štýlom) aj odpovede. Funguje to, lebo každá HTML stránka sa renderuje dynamicky.
 *
 * Prehliadač smie mimo vlastnej domény iba na Supabase (REST, Storage, Realtime) – host
 * sa berie z NEXT_PUBLIC_SUPABASE_URL, žiadne wildcardy. Stripe Checkout a Customer Portal
 * sú top-level presmerovania (CSP sa na ne nevzťahuje), Stripe.js nenačítavame.
 * Novú externú doménu pridávaj iba sem a do testu `csp.test.ts`.
 *
 * Modul nemá ďalšie importy, aby ho mohol použiť `src/proxy.ts` aj Vitest.
 */

export const CSP_HEADER = 'Content-Security-Policy';

type CspOptions = {
  nonce: string;
  /** NEXT_PUBLIC_SUPABASE_URL, napr. https://xyz.supabase.co */
  supabaseUrl: string;
  /** `next dev` – React potrebuje eval a hot reload inline štýly. */
  isDev?: boolean;
};

/** Nonce pre jednu požiadavku: 128 náhodných bitov v base64. */
export function createNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes));
}

export function buildCsp({ nonce, supabaseUrl, isDev = false }: CspOptions): string {
  const supabase = new URL(supabaseUrl);
  const http = supabase.origin;
  const ws = `${supabase.protocol === 'https:' ? 'wss:' : 'ws:'}//${supabase.host}`;

  const directives: Record<string, string[]> = {
    'default-src': ["'self'"],
    'script-src': [
      "'self'",
      `'nonce-${nonce}'`,
      "'strict-dynamic'",
      ...(isDev ? ["'unsafe-eval'"] : []),
    ],
    'style-src': ["'self'", ...(isDev ? ["'unsafe-inline'"] : [`'nonce-${nonce}'`])],
    // data: a blob: – náhľady pred uploadom a prekódovanie cez canvas (odstránenie EXIF).
    'img-src': ["'self'", 'data:', 'blob:', http],
    'font-src': ["'self'"],
    'connect-src': ["'self'", http, ws],
    'media-src': ["'self'", 'blob:'],
    'worker-src': ["'self'"],
    'manifest-src': ["'self'"],
    'frame-src': ["'none'"],
    'object-src': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'"],
    'frame-ancestors': ["'none'"],
  };

  const parts = Object.entries(directives).map(([name, values]) => `${name} ${values.join(' ')}`);
  // Lokálne `next start` beží na http://localhost – upgrade by rozbil e2e testy.
  if (!isDev && supabase.protocol === 'https:') parts.push('upgrade-insecure-requests');
  return parts.join('; ');
}
