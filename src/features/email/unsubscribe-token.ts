/** Kľúč z odkazu v e-maile (`/odhlasit-emaily#t=…`); za `#`, aby sa nikdy nedostal na server v adrese. */
export function tokenFromHash(hash: string): string | null {
  return new URLSearchParams(hash.replace(/^#/, '')).get('t') || null;
}
