'use server';

import { redirect } from 'next/navigation';

import { PASSWORD_SET_KEY, PasswordSchema } from '@/features/auth/password';
import { isPasswordLeaked } from '@/features/auth/pwned-password';
import { createClient, getUserId } from '@/lib/supabase/server';

/**
 * Odhlásenie končí relácie na všetkých zariadeniach, preto sa najprv zmažú aj všetky push odbery
 * – na odhlásený telefón nesmie prísť „Nová správa“. Po prihlásení ich obnoví `PushSync`.
 */
export async function signOut(): Promise<void> {
  const supabase = await createClient();
  const userId = await getUserId();
  if (userId) await supabase.from('push_subscriptions').delete().eq('user_id', userId);
  await supabase.auth.signOut();
  redirect('/sign-in');
}

export type SetPasswordResult = { ok: true } | { ok: false; code: string };

/**
 * Nastaví (alebo zmení) heslo prihláseného používateľa – registrácia aj zabudnuté heslo.
 * Ide cez server, aby sa pred uložením overilo, či heslo neuniklo. Heslo sa nikde neloguje.
 */
export async function setPassword(input: unknown): Promise<SetPasswordResult> {
  const parsed = PasswordSchema.safeParse(input);
  if (!parsed.success) return { ok: false, code: 'weak_password' };
  if (!(await getUserId())) return { ok: false, code: 'session_not_found' };
  if (await isPasswordLeaked(parsed.data)) return { ok: false, code: 'leaked_password' };

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({
    password: parsed.data,
    data: { [PASSWORD_SET_KEY]: true },
  });
  if (error) return { ok: false, code: error.code ?? 'failed' };
  // Príznak sa číta z JWT (getClaims) – bez obnovy by ho server ešte nevidel.
  const { error: refreshError } = await supabase.auth.refreshSession();
  return refreshError ? { ok: false, code: refreshError.code ?? 'failed' } : { ok: true };
}
