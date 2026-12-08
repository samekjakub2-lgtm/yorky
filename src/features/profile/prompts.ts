import { z } from '@/lib/zod';

/**
 * Profilové otázky (icebreakery). Kľúče musia sedieť s `private.profile_prompt_keys()` v DB;
 * text otázky je iba v prekladoch (`prompts.questions.<kľúč>`).
 */
export const PROMPT_KEYS = [
  'ideal_evening',
  'first_date',
  'looking_for_vibe',
  'turn_on',
  'kink_secret',
  'unpopular_opinion',
  'green_flag',
  'weekend_plan',
  'guilty_pleasure',
  'win_me_over',
] as const;

export type PromptKey = (typeof PROMPT_KEYS)[number];

export const MAX_PROMPTS = 3;
export const PROMPT_ANSWER_MAX = 160;

export type ProfilePrompt = { prompt_key: PromptKey; answer: string };

export const PromptKeySchema = z.enum(PROMPT_KEYS);

export const ProfilePromptSchema = z.strictObject({
  prompt_key: PromptKeySchema,
  answer: z.string().trim().min(1).max(PROMPT_ANSWER_MAX),
});

/** Max. 3 otázky, každá najviac raz – rovnaké pravidlá ako CHECK v DB. */
export const PromptsSchema = z
  .array(ProfilePromptSchema)
  .max(MAX_PROMPTS)
  .refine((items) => new Set(items.map((item) => item.prompt_key)).size === items.length, {
    message: 'duplicate_prompt',
  });

/** Hodnota z DB (jsonb) → známe otázky s odpoveďou; čokoľvek neplatné sa ticho vynechá. */
export function parsePrompts(value: unknown): ProfilePrompt[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<PromptKey>();
  const result: ProfilePrompt[] = [];
  for (const item of value) {
    const parsed = ProfilePromptSchema.safeParse(item);
    if (!parsed.success || seen.has(parsed.data.prompt_key)) continue;
    seen.add(parsed.data.prompt_key);
    result.push(parsed.data);
    if (result.length === MAX_PROMPTS) break;
  }
  return result;
}
