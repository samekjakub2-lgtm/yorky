import { type LookingFor, parseLookingFor } from '@/features/profile/attributes';

/**
 * Spoločné položky „Čo hľadám“ – porovnanie robí klient z vlastného profilu (vlastný riadok
 * cez RLS) a hodnôt, ktoré get_profile už vracia; server nič nové nevydáva.
 */
export function sharedLookingFor(
  mine: readonly string[] | null | undefined,
  theirs: readonly string[] | null | undefined,
): Set<LookingFor> {
  const own = new Set(parseLookingFor(mine));
  return new Set(parseLookingFor(theirs).filter((value) => own.has(value)));
}
