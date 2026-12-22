'use server';

import { z } from '@/lib/zod';

import { fromDbError } from '@/lib/db-error';
import type { SwipeCard, SwipeErrorCode, SwipeResult } from '@/features/swipe/types';
import { createClient } from '@/lib/supabase/server';

const SwipeSchema = z.object({
  targetId: z.uuid(),
  direction: z.enum(['like', 'pass']),
});

function swipeError(error: { code?: string } | null): SwipeErrorCode {
  if (error?.code === 'P0402') return 'premium_required';
  if (error?.code === 'P0002') return 'nothing_to_rewind';
  return fromDbError(error, 'swipe.swipeError');
}

/** Like alebo pass. Like ide cez rovnakú logiku ako bežný like (like_profile). */
export async function recordSwipe(
  input: unknown,
): Promise<SwipeResult<{ isMatch: boolean; matchId: string | null }>> {
  const parsed = SwipeSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: 'invalid_input' };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('record_swipe', {
    p_target: parsed.data.targetId,
    p_direction: parsed.data.direction,
  });
  if (error) return { ok: false, error: swipeError(error) };
  const row = data?.[0];
  return { ok: true, data: { isMatch: row?.is_match === true, matchId: row?.match_id ?? null } };
}

/** Vráti posledný pass (Prémium overuje server). `null` = profil už nie je dostupný. */
export async function rewindLastSwipe(): Promise<SwipeResult<SwipeCard | null>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('rewind_last_swipe');
  if (error) return { ok: false, error: swipeError(error) };
  return { ok: true, data: data?.[0] ?? null };
}

/** Zmaže všetky moje passy – preskočené profily sa vrátia do balíčka. */
export async function resetPasses(): Promise<SwipeResult<number>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('reset_passes');
  if (error) return { ok: false, error: swipeError(error) };
  return { ok: true, data: data ?? 0 };
}
