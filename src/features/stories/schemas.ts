import { z } from '@/lib/zod';

/** Najdlhší text príbehu (rovnaký limit stráži DB). */
export const STORY_CAPTION_MAX = 120;
/** Najviac aktívnych príbehov naraz (rovnaký limit stráži DB – P0409). */
export const MAX_ACTIVE_STORIES = 3;
export const STORIES_BUCKET = 'stories';

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const STORY_PATH = new RegExp(`^${UUID}/${UUID}\\.jpg$`);

/** Orezaný text; prázdny = bez textu. */
export function normalizeCaption(value: string | null | undefined): string | null {
  const clean = (value ?? '').replace(/\s+/g, ' ').trim();
  return clean.length > 0 ? clean : null;
}

export const CreateStorySchema = z.object({
  path: z.string().regex(STORY_PATH),
  caption: z
    .string()
    .nullish()
    .transform(normalizeCaption)
    .refine((v) => v === null || v.length <= STORY_CAPTION_MAX),
});
export type CreateStoryInput = z.input<typeof CreateStorySchema>;

export type StoryError =
  | 'incognito'
  | 'too_many'
  | 'rate_limited'
  | 'invalid_input'
  | 'not_authenticated'
  | 'not_allowed'
  | 'generic';

/** Kód chyby z DB → kód pre UI (bez obsahu požiadavky – pravidlo 7). */
export function storyErrorFromDb(code: string | undefined): StoryError {
  switch (code) {
    case 'P0403':
      return 'incognito';
    case 'P0409':
      return 'too_many';
    case 'P0429':
      return 'rate_limited';
    case '22023':
    case '23514':
    case 'P0002':
      return 'invalid_input';
    case '42501':
      return 'not_allowed';
    default:
      return 'generic';
  }
}
