'use server';

import { type ActionResult, fail, ok } from '@/lib/action-result';
import { fromDbError } from '@/lib/db-error';
import { createClient } from '@/lib/supabase/server';

/** Používateľ zavrel upozornenie na udelené prémium – znova sa neukáže (do ďalšieho udelenia). */
export async function markPremiumNoticeSeen(): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc('mark_premium_notice_seen');
  return error ? fail(fromDbError(error, 'premium.markPremiumNoticeSeen')) : ok(undefined);
}
