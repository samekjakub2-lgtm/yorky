'use server';

import { z } from '@/lib/zod';

import { type ActionResult, fail, ok, UuidSchema } from '@/lib/action-result';
import { fromDbError } from '@/lib/db-error';
import { createClient, getUserId } from '@/lib/supabase/server';

export async function blockUser(blockedId: unknown): Promise<ActionResult> {
  const parsed = UuidSchema.safeParse(blockedId);
  if (!parsed.success) return fail('invalid_input');
  const userId = await getUserId();
  if (!userId) return fail('not_authenticated');

  const supabase = await createClient();
  const { error } = await supabase
    .from('blocks')
    .insert({ blocker_id: userId, blocked_id: parsed.data });
  return error ? fail(fromDbError(error, 'safety.blockUser')) : ok(undefined);
}

/** Zruší môj blok (RLS: iba vlastný riadok). Match a lajky, ktoré blok zmazal, sa neobnovia. */
export async function unblockUser(blockedId: unknown): Promise<ActionResult> {
  const parsed = UuidSchema.safeParse(blockedId);
  if (!parsed.success) return fail('invalid_input');
  const userId = await getUserId();
  if (!userId) return fail('not_authenticated');

  const supabase = await createClient();
  const { error } = await supabase
    .from('blocks')
    .delete()
    .eq('blocker_id', userId)
    .eq('blocked_id', parsed.data);
  return error ? fail(fromDbError(error, 'safety.unblockUser')) : ok(undefined);
}

const ReportSchema = z.object({
  reportedId: z.uuid(),
  reason: z.enum([
    'fake_profile',
    'harassment',
    'spam',
    'underage',
    'inappropriate_content',
    'illegal_content',
    'other',
  ]),
  details: z.string().trim().max(1000).optional(),
  /** Nahlásenie konkrétneho príbehu (server overí, že patrí nahlásenému). */
  storyId: z.uuid().optional(),
  /** Nahlásenie súkromného albumu (server overí vlastníka a že ho nahlasujúci videl). */
  albumId: z.uuid().optional(),
});

export async function reportUser(input: unknown): Promise<ActionResult> {
  const parsed = ReportSchema.safeParse(input);
  if (!parsed.success) return fail('invalid_input');
  const userId = await getUserId();
  if (!userId) return fail('not_authenticated');

  const supabase = await createClient();
  const { error } = await supabase.from('reports').insert({
    reporter_id: userId,
    reported_id: parsed.data.reportedId,
    reason: parsed.data.reason,
    details: parsed.data.details ?? null,
    story_id: parsed.data.storyId ?? null,
    album_id: parsed.data.albumId ?? null,
  });
  return error ? fail(fromDbError(error, 'safety.reportUser')) : ok(undefined);
}
