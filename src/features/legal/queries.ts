import 'server-only';

import { hasCurrentConsents } from '@/config/legal';
import { createClient } from '@/lib/supabase/server';

/** Má prihlásený používateľ súhlasy k aktuálnym verziám VOP a zásad? (RLS: iba vlastné.) */
export async function hasMyCurrentConsents(): Promise<boolean> {
  const supabase = await createClient();
  const { data, error } = await supabase.from('user_consents').select('kind, version');
  if (error) throw new Error('consents_lookup_failed');
  return hasCurrentConsents(data);
}
