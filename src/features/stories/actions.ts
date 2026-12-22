'use server';

import { type ActionResult, fail, ok, UuidSchema } from '@/lib/action-result';
import { fromDbError } from '@/lib/db-error';
import { createClient, getUserId } from '@/lib/supabase/server';

import {
  CreateStorySchema,
  STORIES_BUCKET,
  type StoryError,
  storyErrorFromDb,
} from '@/features/stories/schemas';

type StoryResult<T> = { ok: true; data: T } | { ok: false; error: StoryError };

/**
 * Pridá príbeh k už nahranej (prekódovanej) fotke. Cestu, existenciu súboru, inkognito,
 * ban a limity (3 aktívne, 10 za 24 h) overuje server v RPC create_story.
 */
export async function createStory(input: unknown): Promise<StoryResult<string>> {
  const parsed = CreateStorySchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: 'invalid_input' };
  const userId = await getUserId();
  if (!userId) return { ok: false, error: 'not_authenticated' };
  if (!parsed.data.path.startsWith(`${userId}/`)) return { ok: false, error: 'not_allowed' };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('create_story', {
    p_photo_path: parsed.data.path,
    p_caption: parsed.data.caption ?? undefined,
  });
  if (error) return { ok: false, error: storyErrorFromDb(error.code) };
  return { ok: true, data };
}

/** Zmaže vlastný príbeh (RLS: iba vlastník); súbor zmaže server cez frontu mazania. */
export async function deleteMyStory(input: unknown): Promise<ActionResult> {
  const parsed = UuidSchema.safeParse(input);
  if (!parsed.success) return fail('invalid_input');
  const userId = await getUserId();
  if (!userId) return fail('not_authenticated');

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('stories')
    .delete()
    .eq('id', parsed.data)
    .eq('user_id', userId)
    .select('photo_path')
    .maybeSingle();
  if (error) return fail(fromDbError(error, 'stories.deleteMyStory'));
  if (!data) return fail('not_allowed');
  // Súbor zmažeme hneď; keby to zlyhalo, zmaže ho fronta (trigger stories_purge_photo).
  await supabase.storage.from(STORIES_BUCKET).remove([data.photo_path]);
  return ok(undefined);
}
