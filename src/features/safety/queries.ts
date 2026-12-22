import 'server-only';

import { reportDbCrash } from '@/lib/db-error';
import { createClient } from '@/lib/supabase/server';

/**
 * Je účet prihláseného používateľa zabanovaný? (RPC vracia iba stav volajúceho.)
 * Pri chybe vráti false: ban vynucuje databáza (RLS a RPC), táto kontrola iba ukáže
 * zabanovanému vysvetlenie – výpadok nesmie zablokovať celú aplikáciu.
 */
export async function isMyAccountBanned(): Promise<boolean> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('my_account_status');
  if (error) {
    console.error('account_status_lookup_failed', error.code);
    reportDbCrash(error, 'safety.isMyAccountBanned');
    return false;
  }
  return data?.[0]?.is_banned ?? false;
}
