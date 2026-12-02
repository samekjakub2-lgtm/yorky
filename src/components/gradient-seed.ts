/**
 * Páry farieb pre avatary a dlaždice bez fotky – vyberajú sa deterministicky podľa ID.
 *
 * Celé triedy Tailwindu (nie `style={{ backgroundImage }}`): prísna CSP nepovoľuje inline
 * atribúty `style` v HTML zo servera (src/lib/security/csp.ts). Tailwind ich nájde iba ako
 * celé reťazce, preto ich neskladaj dynamicky.
 */
const PALETTE = [
  'bg-linear-150 from-[#ef5f63] to-[#f7a88a]',
  'bg-linear-150 from-[#7b3fa0] to-[#ef5f63]',
  'bg-linear-150 from-[#f08a6a] to-[#ffc29a]',
  'bg-linear-150 from-[#3b2a7a] to-[#f7a88a]',
  'bg-linear-150 from-[#d9455e] to-[#5a2d82]',
  'bg-linear-150 from-[#ffa45c] to-[#ef5f63]',
  'bg-linear-150 from-[#2b1f63] to-[#9a5fd0]',
  'bg-linear-150 from-[#b14a7a] to-[#f7a88a]',
] as const;

/** Vráti triedy s farebným prechodom pre daný kľúč (napr. ID používateľa); rovnaký kľúč = rovnaká farba. */
export function seededGradientClass(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  return PALETTE[Math.abs(hash) % PALETTE.length];
}
