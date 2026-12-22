'use server';

import { redirect } from 'next/navigation';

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
