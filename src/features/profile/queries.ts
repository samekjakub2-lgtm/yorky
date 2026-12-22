import 'server-only';

import {
  ATTRIBUTE_CATALOG_COLUMNS,
  type AttributeCatalog,
  buildCatalog,
  EMPTY_CATALOG,
} from '@/features/profile/attribute-catalog';
import { reportDbCrash } from '@/lib/db-error';
import { createClient } from '@/lib/supabase/server';

/** Má prihlásený používateľ vytvorený profil? (RLS: vidí iba vlastný riadok.) */
export async function hasMyProfile(): Promise<boolean> {
  const supabase = await createClient();
  const { data, error } = await supabase.from('profiles').select('id').maybeSingle();
  if (error) throw new Error('profile_lookup_failed');
  return data !== null;
}

/**
 * Aktívne voľby „O mne v skratke“ (katalóg spravuje admin). Pri chybe prázdny katalóg –
 * appka beží ďalej, iba bez štítkov; logujeme iba kód chyby.
 */
export async function getAttributeCatalog(): Promise<AttributeCatalog> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('profile_attribute_options')
    .select(ATTRIBUTE_CATALOG_COLUMNS);
  if (error) {
    console.error('attribute_catalog_failed', error.code);
    reportDbCrash(error, 'profile.getAttributeCatalog');
    return EMPTY_CATALOG;
  }
  return buildCatalog(data);
}
