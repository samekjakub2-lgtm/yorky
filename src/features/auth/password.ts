import { z } from '@/lib/zod';

// bcrypt v Supabase Auth berie najviac 72 bajtov; minimum je prísnejšie ako predvolené v Supabase.
export const PasswordSchema = z
  .string()
  .min(8)
  .refine((p) => new TextEncoder().encode(p).length <= 72);

/**
 * Príznak v `user_metadata` (a teda v JWT): používateľ si už nastavil heslo a ďalej
 * sa prihlasuje heslom, nie kódom z e-mailu. Ide iba o UX – heslo overuje Supabase.
 */
export const PASSWORD_SET_KEY = 'password_set';

export function isPasswordSet(userMetadata: unknown): boolean {
  return (
    typeof userMetadata === 'object' &&
    userMetadata !== null &&
    PASSWORD_SET_KEY in userMetadata &&
    (userMetadata as Record<string, unknown>)[PASSWORD_SET_KEY] === true
  );
}
