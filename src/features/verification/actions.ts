'use server';

import { VERIFICATION_CONSENT_VERSION } from '@/config/legal';
import { isSelfiePathFor, parseGesture, SelfiePathSchema } from '@/features/verification/schemas';
import type { Gesture } from '@/features/verification/schemas';
import { type ActionError } from '@/lib/action-result';
import { fromDbError } from '@/lib/db-error';
import { createClient, getUserId } from '@/lib/supabase/server';

export type VerificationError = ActionError | 'photo_required' | 'already' | 'expired';
export type VerificationResult<T = undefined> =
  { ok: true; data: T } | { ok: false; error: VerificationError };

const ok = <T>(data: T): VerificationResult<T> => ({ ok: true, data });
const fail = (error: VerificationError): VerificationResult<never> => ({ ok: false, error });

/** P0420 = chýba profilová fotka, P0409 = už overený / čaká, P0408 = gesto vypršalo. */
function fromVerificationDbError(error: { code?: string } | null): VerificationError {
  if (error?.code === 'P0420') return 'photo_required';
  if (error?.code === 'P0409') return 'already';
  if (error?.code === 'P0408') return 'expired';
  return fromDbError(error, 'verification.fromVerificationDbError');
}

/** Pridelí (alebo vráti platné) gesto – vyberá ho server, nie klient. */
export async function beginVerification(): Promise<VerificationResult<Gesture>> {
  if (!(await getUserId())) return fail('not_authenticated');
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('begin_verification');
  if (error) return fail(fromVerificationDbError(error));
  const gesture = parseGesture(data);
  return gesture ? ok(gesture) : fail('generic');
}

/** Odošle žiadosť so selfie (už nahranou) a zapíše súhlas so spracovaním. */
export async function submitVerification(path: unknown): Promise<VerificationResult> {
  const parsed = SelfiePathSchema.safeParse(path);
  if (!parsed.success) return fail('invalid_input');
  const userId = await getUserId();
  if (!userId) return fail('not_authenticated');
  if (!isSelfiePathFor(userId, parsed.data)) return fail('not_allowed');

  const supabase = await createClient();
  const { error } = await supabase.rpc('submit_verification', {
    p_path: parsed.data,
    p_consent_version: VERIFICATION_CONSENT_VERSION,
  });
  return error ? fail(fromVerificationDbError(error)) : ok(undefined);
}

/** Zruší čakajúcu žiadosť – selfie sa hneď zmaže (fronta purge-storage). */
export async function cancelVerification(): Promise<VerificationResult> {
  if (!(await getUserId())) return fail('not_authenticated');
  const supabase = await createClient();
  const { error } = await supabase.rpc('cancel_verification');
  return error ? fail(fromVerificationDbError(error)) : ok(undefined);
}
