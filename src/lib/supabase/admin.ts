import 'server-only';

import { createClient } from '@supabase/supabase-js';

import { publicEnv } from '@/lib/env';
import { reportHandledError } from '@/lib/monitoring/report-error';
import type { Database } from '@/types/database';

/**
 * ⚠️ service_role obchádza RLS. Iba pre webhooky a admin úlohy (Stripe webhook),
 * NIKDY na čítanie dát pre bežnú požiadavku používateľa.
 */
export function createAdminClient() {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) throw new Error('Missing SUPABASE_SECRET_KEY');
  return createClient<Database>(publicEnv.NEXT_PUBLIC_SUPABASE_URL, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/**
 * Ako createAdminClient, ale pri chýbajúcom kľúči vráti null namiesto výnimky – pre admin
 * stránky, ktoré majú fungovať aj bez podpísaných URL (inak by padla celá stránka).
 */
export function tryCreateAdminClient() {
  if (!process.env.SUPABASE_SECRET_KEY) {
    console.error('supabase_secret_key_missing');
    reportHandledError('supabase_secret_key_missing', 'supabase.admin');
    return null;
  }
  return createAdminClient();
}
