'use server';

import { type ActionResult, fail, fromDbError, ok } from '@/lib/action-result';
import { createClient } from '@/lib/supabase/server';
import { SendTapSchema } from '@/features/taps/schemas';

/**
 * Pošle žmurknutie. 'cooldown' = tomuto človeku som už za posledných 24 h žmurkol
 * (stráži databáza, RPC vráti P0409).
 */
export async function sendTap(input: unknown): Promise<ActionResult<'sent' | 'cooldown'>> {
  const parsed = SendTapSchema.safeParse(input);
  if (!parsed.success) return fail('invalid_input');
  const supabase = await createClient();
  const { error } = await supabase.rpc('send_tap', {
    p_user_id: parsed.data.userId,
    p_type: parsed.data.type,
  });
  if (error?.code === 'P0409') return ok('cooldown');
  return error ? fail(fromDbError(error)) : ok('sent');
}
