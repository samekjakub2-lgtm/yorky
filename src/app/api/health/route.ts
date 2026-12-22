import { createHash, timingSafeEqual } from 'node:crypto';

import { createAdminClient } from '@/lib/supabase/admin';

// Kontrola pre externý monitor (docs/monitoring.md): ping každých 5–15 minút ukáže výpadok
// a zároveň drží bezplatný Supabase projekt aktívny.
export const dynamic = 'force-dynamic';

const DB_TIMEOUT_MS = 5_000;
const NO_STORE = { 'Cache-Control': 'no-store' };

function isAuthorized(header: string | null): boolean {
  const token = process.env.HEALTHCHECK_TOKEN;
  if (!token || token.length < 32 || !header) return false;
  // Rovnako dlhé odtlačky – porovnanie neprezradí dĺžku ani začiatok tokenu.
  const digest = (value: string) => createHash('sha256').update(value).digest();
  return timingSafeEqual(digest(header), digest(`Bearer ${token}`));
}

/**
 * `Authorization: Bearer <HEALTHCHECK_TOKEN>` → 200/503. Bez tokenu 404, aby sa adresa nedala
 * odlíšiť od neexistujúcej a nikto cudzí nezaťažoval databázu.
 *
 * service_role: systémová úloha bez používateľa. Číta iba kľúč z katalógu volieb profilu
 * (žiadny osobný údaj) a do odpovede nedá nič okrem stavu.
 */
export async function GET(request: Request) {
  if (!isAuthorized(request.headers.get('authorization'))) {
    return new Response(null, { status: 404, headers: NO_STORE });
  }
  const ok = await canReadDatabase();
  return Response.json(
    { status: ok ? 'ok' : 'unavailable' },
    { status: ok ? 200 : 503, headers: NO_STORE },
  );
}

async function canReadDatabase(): Promise<boolean> {
  try {
    const { error } = await createAdminClient()
      .from('profile_attribute_options')
      .select('key')
      .limit(1)
      .abortSignal(AbortSignal.timeout(DB_TIMEOUT_MS));
    if (error) console.error('healthcheck_failed', error.code);
    return !error;
  } catch (error) {
    console.error('healthcheck_failed', error instanceof Error ? error.name : 'unknown');
    return false;
  }
}
