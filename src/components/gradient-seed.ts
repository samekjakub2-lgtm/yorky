/** Páry farieb pre avatary a dlaždice bez fotky – vyberajú sa deterministicky podľa ID. */
const PALETTE = [
  ['#ff4f81', '#ff8a5c'],
  ['#7b5cff', '#ff6fb5'],
  ['#ff8a5c', '#ffc36b'],
  ['#2fb6a8', '#7b5cff'],
  ['#e0446c', '#7a2a55'],
  ['#ffa24f', '#ff4f81'],
  ['#5c7bff', '#2fb6a8'],
  ['#c04fff', '#ff8a5c'],
] as const;

/** Vráti CSS prechod pre daný kľúč (napr. ID používateľa); rovnaký kľúč = rovnaká farba. */
export function seededGradient(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  const [from, to] = PALETTE[Math.abs(hash) % PALETTE.length];
  return `linear-gradient(150deg, ${from}, ${to})`;
}
