'use server';

import { type ActionResult, fail, ok } from '@/lib/action-result';
import { fromDbError } from '@/lib/db-error';
import { createClient } from '@/lib/supabase/server';

import { SetStatusSchema } from '@/features/status/schemas';

/** Nastaví status „Práve teraz“ na 2 alebo 4 h. Čas vypršania určí server; vráti ho. */
export async function setMyStatus(input: unknown): Promise<ActionResult<string>> {
  const parsed = SetStatusSchema.safeParse(input);
  if (!parsed.success) return fail('invalid_input');
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('set_my_status', {
    p_preset: parsed.data.preset ?? undefined,
    p_text: parsed.data.text ?? undefined,
    p_hours: parsed.data.hours,
  });
  return error ? fail(fromDbError(error, 'status.setMyStatus')) : ok(data);
}

export async function clearMyStatus(): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc('clear_my_status');
  return error ? fail(fromDbError(error, 'status.clearMyStatus')) : ok(undefined);
}
