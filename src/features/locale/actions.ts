'use server';

import { type ActionResult, fail, ok } from '@/lib/action-result';
import { fromDbError } from '@/lib/db-error';
import { planLanguageSync } from '@/i18n/config';
import { createClient } from '@/lib/supabase/server';
import { z } from '@/lib/zod';

import { readDeviceLocale, saveAccountLocale, writeDeviceLocale } from './server';

const LocaleSchema = z.enum(['sk', 'cs']);

/**
 * Prepínač SK | CZ: uloží ručnú voľbu do cookie (najvyššia priorita na tomto zariadení)
 * a prihlásenému aj do účtu. Klient potom zavolá router.refresh() – bez tvrdého reloadu.
 */
export async function setLanguage(input: unknown): Promise<ActionResult> {
  const parsed = LocaleSchema.safeParse(input);
  if (!parsed.success) return fail('invalid_input');
  await writeDeviceLocale(parsed.data);

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims.sub;
  if (userId) {
    const error = await saveAccountLocale(supabase, userId, parsed.data);
    if (error) return fail(fromDbError(error, 'locale.setLanguage'));
  }
  return ok(undefined);
}

/**
 * Po prihlásení: jazyk uložený v účte prepíše cookie (nové zariadenie), a ak ho účet
 * nemá, prevezme ručnú voľbu z tohto zariadenia. Vracia, či sa jazyk UI zmenil.
 */
export async function syncLanguageAfterSignIn(): Promise<ActionResult<{ changed: boolean }>> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims.sub;
  if (!userId) return fail('not_authenticated');

  const { data: profile } = await supabase
    .from('profiles')
    .select('preferred_language')
    .eq('id', userId)
    .maybeSingle();
  const plan = planLanguageSync({
    accountPreference: profile?.preferred_language,
    deviceCookie: await readDeviceLocale(),
  });
  if (plan.setCookie) await writeDeviceLocale(plan.setCookie);
  if (plan.saveToAccount) {
    const error = await saveAccountLocale(supabase, userId, plan.saveToAccount);
    if (error) return fail(fromDbError(error, 'locale.syncLanguageAfterSignIn'));
  }
  return ok({ changed: plan.setCookie !== null });
}
