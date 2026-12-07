'use server';

import { type ActionResult, fail, ok } from '@/lib/action-result';
import { z } from '@/lib/zod';

import { writeTheme } from './server';
import { themes } from './theme';

const ThemeSchema = z.enum(themes);

/** Prepínač Tmavý | Svetlý: uloží voľbu do cookie; klient potom zavolá router.refresh(). */
export async function setTheme(input: unknown): Promise<ActionResult> {
  const parsed = ThemeSchema.safeParse(input);
  if (!parsed.success) return fail('invalid_input');
  await writeTheme(parsed.data);
  return ok(undefined);
}
