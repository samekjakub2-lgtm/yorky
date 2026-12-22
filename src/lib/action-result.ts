import { z } from '@/lib/zod';

export type ActionError =
  'invalid_input' | 'not_authenticated' | 'not_allowed' | 'rate_limited' | 'generic';
export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; error: ActionError };

export const ok = <T>(data: T): ActionResult<T> => ({ ok: true, data });
export const fail = (error: ActionError): ActionResult<never> => ({ ok: false, error });

export const UuidSchema = z.uuid();
