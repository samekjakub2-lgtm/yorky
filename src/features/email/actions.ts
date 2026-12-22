'use server';

import { type ActionResult, fail, ok, UuidSchema } from '@/lib/action-result';
import { publicEnv } from '@/lib/env';

const TIMEOUT_MS = 8_000;

/**
 * Vypne e-maily o neprečítaných správach podľa kľúča z e-mailu – bez prihlásenia. Kľúč overí
 * Edge Function `email-unsubscribe`; ide v tele požiadavky (nie v adrese) a neloguje sa.
 */
export async function unsubscribeFromEmails(token: unknown): Promise<ActionResult> {
  const parsed = UuidSchema.safeParse(token);
  if (!parsed.success) return fail('invalid_input');
  try {
    const response = await fetch(
      `${publicEnv.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/email-unsubscribe`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: parsed.data }),
        cache: 'no-store',
        signal: AbortSignal.timeout(TIMEOUT_MS),
      },
    );
    return response.ok ? ok(undefined) : fail('generic');
  } catch {
    return fail('generic');
  }
}
