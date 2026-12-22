'use server';

import { z } from '@/lib/zod';

import { writePushPromptDismissal } from '@/features/push/push-hint-server';
import { type ActionResult, fail, ok } from '@/lib/action-result';
import { fromDbError } from '@/lib/db-error';
import { createClient, getUserId } from '@/lib/supabase/server';

const EndpointSchema = z.url().startsWith('https://').max(1000);

const PushSubscriptionSchema = z.object({
  endpoint: EndpointSchema,
  keys: z.object({
    p256dh: z.string().min(1).max(200),
    auth: z.string().min(1).max(100),
  }),
});

/**
 * Uloží Web Push odber prihláseného používateľa (iba technické údaje odberu).
 * Ak na tom istom zariadení predtým bol prihlásený iný účet, odber prevezme tento.
 * Už uložený odber iba potvrdí (volá sa pri každom otvorení appky – `PushSync`).
 */
export async function savePushSubscription(input: unknown): Promise<ActionResult> {
  const parsed = PushSubscriptionSchema.safeParse(input);
  if (!parsed.success) return fail('invalid_input');
  const userId = await getUserId();
  if (!userId) return fail('not_authenticated');

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from('push_subscriptions')
    .select('id')
    .eq('endpoint', parsed.data.endpoint)
    .eq('user_id', userId)
    .maybeSingle();
  if (existing) return ok(undefined);

  const { error } = await supabase.rpc('save_push_subscription', {
    p_endpoint: parsed.data.endpoint,
    p_p256dh: parsed.data.keys.p256dh,
    p_auth: parsed.data.keys.auth,
  });
  return error ? fail(fromDbError(error, 'push.savePushSubscription')) : ok(undefined);
}

/** Zmaže odber tohto zariadenia – upozornenia sem prestanú chodiť. */
export async function deletePushSubscription(endpoint: unknown): Promise<ActionResult> {
  const parsed = EndpointSchema.safeParse(endpoint);
  if (!parsed.success) return fail('invalid_input');
  const userId = await getUserId();
  if (!userId) return fail('not_authenticated');

  const supabase = await createClient();
  const { error } = await supabase
    .from('push_subscriptions')
    .delete()
    .eq('endpoint', parsed.data)
    .eq('user_id', userId);
  return error ? fail(fromDbError(error, 'push.deletePushSubscription')) : ok(undefined);
}

/**
 * Zmaže odber tohto zariadenia, ak patrí inému účtu – kým nový človek nemá profil, vlastný
 * odber uložiť nemôže a na zdieľaný telefón by chodili upozornenia predchádzajúceho.
 */
export async function releasePushEndpoint(endpoint: unknown): Promise<ActionResult> {
  const parsed = EndpointSchema.safeParse(endpoint);
  if (!parsed.success) return fail('invalid_input');
  if (!(await getUserId())) return fail('not_authenticated');

  const supabase = await createClient();
  const { error } = await supabase.rpc('release_push_endpoint', { p_endpoint: parsed.data });
  return error ? fail(fromDbError(error, 'push.releasePushEndpoint')) : ok(undefined);
}

/** „Teraz nie“ vo výzve na upozornenia – zapamätá sa iba v cookie tohto zariadenia. */
export async function dismissPushPrompt(): Promise<void> {
  await writePushPromptDismissal();
}
