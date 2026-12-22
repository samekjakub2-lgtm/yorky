'use server';

import { type ActionResult, fail, ok } from '@/lib/action-result';
import { fromDbError } from '@/lib/db-error';
import { createClient } from '@/lib/supabase/server';

/**
 * Zaznamená moju aktivitu (online stav). Server zapisuje najviac raz za 4 minúty,
 * častejšie volanie je lacné a nič nezapíše.
 */
export async function touchActivity(): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc('touch_activity');
  return error ? fail(fromDbError(error, 'presence.touchActivity')) : ok(undefined);
}
