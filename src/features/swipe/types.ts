import type { Database } from '@/types/database';

/** Jedna karta z RPC get_swipe_deck / rewind_last_swipe – iba pásmo vzdialenosti, nikdy poloha. */
export type SwipeCard = Database['public']['Functions']['get_swipe_deck']['Returns'][number];

/** Chyby swipovania: P0402 = treba Prémium, P0002 = nie je čo vrátiť. */
export type SwipeErrorCode =
  | 'invalid_input'
  | 'not_authenticated'
  | 'not_allowed'
  | 'rate_limited'
  | 'generic'
  | 'premium_required'
  | 'nothing_to_rewind';

export type SwipeResult<T = undefined> =
  { ok: true; data: T } | { ok: false; error: SwipeErrorCode };

/** Koľko kariet má ostať v zásobníku, keď sa v pozadí dočíta ďalšia dávka. */
export const DECK_REFILL_AT = 4;
export const DECK_BATCH = 20;
/** Koľko nasledujúcich kariet má vopred načítanú prvú fotku. */
export const PRELOAD_AHEAD = 3;
