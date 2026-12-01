import { z } from 'zod';

/**
 * Zod v režime bez JIT. Zod 4 inak pri prvom parse objektu skúša `new Function("")`
 * a prísna CSP (bez 'unsafe-eval', src/lib/security/csp.ts) to nahlási ako porušenie.
 * Konfigurácia musí bežať pred vytvorením prvej schémy – preto sa Zod importuje iba
 * cez tento modul (stráži ESLint `no-restricted-imports`).
 */
z.config({ jitless: true });

export { z };
