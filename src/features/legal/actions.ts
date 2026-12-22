'use server';

import { redirect } from 'next/navigation';

import { PRIVACY_VERSION, TERMS_VERSION } from '@/config/legal';
import { ConsentInputSchema } from '@/features/legal/schemas';
import { type ActionResult, fail, ok } from '@/lib/action-result';
import { fromDbError } from '@/lib/db-error';
import { createClient, getUserId } from '@/lib/supabase/server';

/**
 * Zapíše súhlasy do audit trailu (`user_consents`). Verzie dokumentov berie server
 * z `src/config/legal.ts`, nikdy od klienta. Volá ju onboarding aj obrazovka /suhlas.
 */
export async function recordMyConsents(input: unknown): Promise<ActionResult> {
  const parsed = ConsentInputSchema.safeParse(input);
  if (!parsed.success) return fail('invalid_input');
  if (!(await getUserId())) return fail('not_authenticated');

  const supabase = await createClient();
  const { error } = await supabase.rpc('accept_legal_consents', {
    p_terms_version: TERMS_VERSION,
    p_privacy_version: PRIVACY_VERSION,
    p_age_18: parsed.data.age_18,
    p_sensitive_data: parsed.data.sensitive_data,
  });
  if (error) return fail(fromDbError(error, 'legal.recordMyConsents'));
  return ok(undefined);
}

/** Obrazovka /suhlas: nový súhlas k aktuálnym verziám, potom späť do aplikácie. */
export async function acceptCurrentConsents(input: unknown): Promise<ActionResult> {
  const result = await recordMyConsents(input);
  if (!result.ok) return result;
  redirect('/discover');
}
