import 'server-only';

import type { ActionError } from '@/lib/action-result';
import { reportHandledError } from '@/lib/monitoring/report-error';

type DbError = { code?: string } | null;

/**
 * Pád infraštruktúry, nie očakávaná odpoveď (limit, zákaz, neplatný vstup): spojenie, prostriedky,
 * časový limit, chýbajúci stĺpec či funkcia, nedostupné PostgREST. Bez kódu = zlyhala sieť.
 */
const CRASH_CODE = /^(?:08|25|42|53|54|55|57|58|XX)[0-9A-Z]{3}$|^PGRST[02]\d\d$/;

export function isDbCrash(error: DbError): boolean {
  if (!error) return false;
  return !error.code || (error.code !== '42501' && CRASH_CODE.test(error.code));
}

/** Ohlási pád databázy na súkromný webhook (iba kód chyby a názov operácie). */
export function reportDbCrash(error: DbError, operation: string): void {
  if (isDbCrash(error)) reportHandledError(`db_${error?.code || 'unreachable'}`, operation);
}

/**
 * Preloží chybu Postgres/Supabase na kód pre UI. Nikdy nelogujeme obsah požiadavky
 * ani osobné údaje – iba kód chyby (CLAUDE.md, pravidlo 7).
 *
 * @param operation pevný názov, napr. `chat.sendMessage` – pri páde databázy ide do hlásenia
 */
export function fromDbError(error: DbError, operation: string): ActionError {
  switch (error?.code) {
    case 'P0429':
      return 'rate_limited';
    case '42501':
      return 'not_allowed';
    case '22023':
    case '23514':
      return 'invalid_input';
    default:
      reportDbCrash(error, operation);
      return 'generic';
  }
}
