import type { Database } from '@/types/database';

/** Jeden riadok z RPC discover_nearby (iba pásmo vzdialenosti, nikdy poloha ani časy). */
export type NearbyPerson = Database['public']['Functions']['discover_nearby']['Returns'][number];

export const MAX_STORIES = 20;
export const MAX_NEWCOMERS = 4;

/** Má človek aktívny status „Práve teraz“? (Vypršaný status server vracia ako null.) */
type WithStatus = { status_preset?: string | null; status_text?: string | null };

export function hasStatus(person: WithStatus): boolean {
  return !!person.status_preset || !!person.status_text?.trim();
}

/**
 * Ľudia do pásu „Práve teraz“: iba tí s aktívnym statusom z už načítaného Okolia,
 * v rovnakom poradí ako mriežka (podľa pásma vzdialenosti) – žiadna nová požiadavka na server.
 */
export function pickStories<T extends WithStatus>(
  people: readonly T[],
  max: number = MAX_STORIES,
): T[] {
  return people.filter(hasStatus).slice(0, max);
}

/**
 * „Noví v okolí“: profily mladšie ako 7 dní (server vracia iba áno/nie). Poradie ostáva
 * podľa pásma vzdialenosti, nie podľa času registrácie – ten klient nepozná.
 */
export function pickNewcomers<T extends { is_new?: boolean | null }>(
  people: readonly T[],
  max: number = MAX_NEWCOMERS,
): T[] {
  return people.filter((person) => person.is_new === true).slice(0, max);
}

/** Štítky na dlaždicu: pozícia a potom „čo hľadám“, najviac `max` kusov. */
export function tileTags<T>(role: T | null, lookingFor: readonly T[], max: number): T[] {
  return [...(role ? [role] : []), ...lookingFor].slice(0, Math.max(0, max));
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/** Počet žmurknutí prijatých za posledných 7 dní (list_taps vracia posledné od každého za 30 dní). */
export function countRecentTaps(
  taps: readonly { created_at: string }[],
  now: number = Date.now(),
): number {
  return taps.filter((tap) => now - new Date(tap.created_at).getTime() <= WEEK_MS).length;
}
