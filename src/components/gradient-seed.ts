/**
 * Páry farieb pre avatary a dlaždice bez fotky – vyberajú sa deterministicky podľa ID.
 *
 * Celé triedy Tailwindu (nie `style={{ backgroundImage }}`): prísna CSP nepovoľuje inline
 * atribúty `style` v HTML zo servera (src/lib/security/csp.ts). Tailwind ich nájde iba ako
 * celé reťazce, preto ich neskladaj dynamicky.
 */
const PALETTE = [
  'bg-linear-150 from-[#ff4f81] to-[#ff8a5c]',
  'bg-linear-150 from-[#7b5cff] to-[#ff6fb5]',
  'bg-linear-150 from-[#ff8a5c] to-[#ffc36b]',
  'bg-linear-150 from-[#2fb6a8] to-[#7b5cff]',
  'bg-linear-150 from-[#e0446c] to-[#7a2a55]',
  'bg-linear-150 from-[#ffa24f] to-[#ff4f81]',
  'bg-linear-150 from-[#5c7bff] to-[#2fb6a8]',
  'bg-linear-150 from-[#c04fff] to-[#ff8a5c]',
] as const;

/** Vráti triedy s farebným prechodom pre daný kľúč (napr. ID používateľa); rovnaký kľúč = rovnaká farba. */
export function seededGradientClass(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  return PALETTE[Math.abs(hash) % PALETTE.length];
}
