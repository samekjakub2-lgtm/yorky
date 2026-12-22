import 'server-only';

import { createHash } from 'node:crypto';

const RANGE_URL = 'https://api.pwnedpasswords.com/range/';
const TIMEOUT_MS = 2_000;

/**
 * Objavilo sa heslo v známom úniku? (Have I Been Pwned, k-anonymita)
 *
 * Von ide iba prvých 5 znakov SHA-1; zvyšok sa porovná tu. `Add-Padding` vyrovná veľkosť
 * odpovede (doplnené riadky majú počet 0). Pri výpadku či pomalej odpovedi vráti false –
 * nastavenie hesla nesmie závisieť od cudzej služby. Loguje sa iba technický kód.
 */
export async function isPasswordLeaked(password: string): Promise<boolean> {
  const hash = createHash('sha1').update(password, 'utf8').digest('hex').toUpperCase();
  const suffix = hash.slice(5);
  try {
    const response = await fetch(RANGE_URL + hash.slice(0, 5), {
      headers: { 'Add-Padding': 'true', 'User-Agent': 'pwned-password-check' },
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) {
      console.error('pwned_password_check_failed', response.status);
      return false;
    }
    const lines = (await response.text()).split('\n');
    return lines.some((line) => {
      const [candidate, count] = line.trim().split(':');
      return candidate?.toUpperCase() === suffix && Number(count) > 0;
    });
  } catch (error) {
    // Iba typ chyby (TimeoutError, TypeError) – správa by mohla obsahovať adresu s prefixom.
    console.error('pwned_password_check_failed', error instanceof Error ? error.name : 'unknown');
    return false;
  }
}
