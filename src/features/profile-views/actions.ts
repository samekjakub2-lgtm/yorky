'use server';

import { type ActionResult, fail, ok, UuidSchema } from '@/lib/action-result';
import { createClient } from '@/lib/supabase/server';

/**
 * Zaznamená návštevu cudzieho profilu. Volá sa z klienta po otvorení detailu (POST),
 * nie pri vykreslení stránky – prednačítanie odkazu (prefetch) tak návštevu nezapíše.
 * Server nič nezapíše v inkognite, pri bloku, vlastnom profile ani do 6 h od poslednej.
 */
export async function recordProfileView(userId: unknown): Promise<ActionResult> {
  const parsed = UuidSchema.safeParse(userId);
  if (!parsed.success) return fail('invalid_input');
  const supabase = await createClient();
  const { error } = await supabase.rpc('record_profile_view', { p_user_id: parsed.data });
  return error ? fail('generic') : ok(undefined);
}
