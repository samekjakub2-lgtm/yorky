import { after } from 'next/server';

import { buildErrorEvent, webhookBody } from '@/lib/monitoring/error-event';

// Iba server: volá sa zo `src/instrumentation.ts`, Server Actions a Route Handlerov.
// `import 'server-only'` tu nejde – inštrumentácia beží mimo vrstvy React Server Components.

const TIMEOUT_MS = 2_000;
const REPEAT_AFTER_MS = 5 * 60_000;
const MAX_REMEMBERED = 200;

/** Naposledy odoslané chyby tejto inštancie – výpadok nesmie zahltiť webhook. */
const lastSent = new Map<string, number>();

function webhookUrl(): URL | null {
  const raw = process.env.ERROR_WEBHOOK_URL;
  if (!raw || !URL.canParse(raw)) return null;
  const url = new URL(raw);
  return url.protocol === 'https:' ? url : null;
}

/**
 * Pošle anonymné hlásenie (iba polia `ErrorEvent`). Bez `ERROR_WEBHOOK_URL` nerobí nič.
 * Nikdy nevyhodí chybu a najneskôr po 2 s skončí.
 */
export async function sendErrorReport(error: unknown, route: string): Promise<void> {
  try {
    const url = webhookUrl();
    if (!url) return;
    const event = buildErrorEvent(error, route);
    const key = `${event.error}|${event.route}|${event.digest ?? ''}`;
    const now = Date.now();
    if (now - (lastSent.get(key) ?? -Infinity) < REPEAT_AFTER_MS) return;
    if (lastSent.size >= MAX_REMEMBERED) lastSent.clear();
    lastSent.set(key, now);
    await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: webhookBody(url, event),
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    // Bez logu s podrobnosťami: chyba fetch môže obsahovať adresu webhooku.
    console.error('error_report_failed');
  }
}

/**
 * Pre ošetrené serverové pády (`try/catch`, chyba databázy, odpoveď 500), ktoré sa nedostanú do
 * `onRequestError`. Odošle sa až po odpovedi, takže používateľ nečaká.
 *
 * @param error chyba alebo náš kód (napr. `'data_export_failed'`)
 * @param route vzor adresy alebo názov operácie – pevný text, nikdy hodnota od používateľa
 */
export function reportHandledError(error: unknown, route: string): void {
  if (!process.env.ERROR_WEBHOOK_URL) return;
  try {
    after(() => sendErrorReport(error, route));
  } catch {
    // Mimo požiadavky (napr. testy) `after` nie je k dispozícii.
    void sendErrorReport(error, route);
  }
}
