import type { ReactNode } from 'react';

/**
 * Stredný stĺpec pre formuláre a nastavenia na širokej obrazovke (desktop). Na mobile nič nemení –
 * riadky formulára roztiahnuté na celý monitor by sa zle čítali.
 */
export function NarrowColumn({ children }: { children: ReactNode }) {
  return <div className="md:mx-auto md:max-w-2xl">{children}</div>;
}
