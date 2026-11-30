// Úplné zmazanie účtu: Stripe zákazník (zruší predplatné), chatové a profilové
// fotky v Storage a auth.users (zvyšok – profil, poloha, správy, push odbery… – zmaže ON DELETE CASCADE).
//
// Secrets: STRIPE_SECRET_KEY (voliteľné – bez neho sa krok Stripe preskočí).
import { createClient } from 'npm:@supabase/supabase-js@2';

import { createAdminClient, json } from '../_shared/supabase-admin.ts';

const BUCKET = 'profile-photos';
const CHAT_BUCKET = 'chat-photos';

type AdminClient = ReturnType<typeof createAdminClient>;

/** Zmaže všetky súbory v priečinku (po dávkach po 100). false = chyba. */
async function emptyFolder(admin: AdminClient, bucket: string, folder: string): Promise<boolean> {
  for (;;) {
    const { data: files, error } = await admin.storage.from(bucket).list(folder, { limit: 100 });
    if (error) return false;
    if (!files || files.length === 0) return true;
    const { error: removeError } = await admin.storage
      .from(bucket)
      .remove(files.map((f) => `${folder}/${f.name}`));
    if (removeError) return false;
  }
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  // Overenie volajúceho cez jeho JWT.
  const userClient = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY')!,
    { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } },
  );
  const { data: userData, error: userError } = await userClient.auth.getUser();
  if (userError || !userData.user) return json({ error: 'unauthorized' }, 401);
  const userId = userData.user.id;

  const admin = createAdminClient();

  // 1) Stripe – zmazanie zákazníka okamžite zruší jeho predplatné.
  const stripeKey = Deno.env.get('STRIPE_SECRET_KEY');
  const { data: customer, error: customerError } = await admin
    .from('stripe_customers')
    .select('customer_id')
    .eq('user_id', userId)
    .maybeSingle();
  if (customerError) return json({ error: 'stripe_lookup_failed' }, 500);
  if (customer) {
    if (!stripeKey) return json({ error: 'stripe_not_configured' }, 500);
    const response = await fetch(
      `https://api.stripe.com/v1/customers/${encodeURIComponent(customer.customer_id)}`,
      { method: 'DELETE', headers: { Authorization: `Bearer ${stripeKey}` } },
    );
    // 404 = zákazník už neexistuje, môžeme pokračovať.
    if (!response.ok && response.status !== 404)
      return json({ error: 'stripe_delete_failed' }, 502);
  }

  // 2) Chatové fotky – zmazaním účtu zmiznú jeho konverzácie (kaskáda) aj so správami
  //    druhej strany, preto mažeme fotky OBOCH účastníkov každej jeho konverzácie.
  const { data: conversations, error: convError } = await admin
    .from('conversations')
    .select('id, user_a, user_b')
    .or(`user_a.eq.${userId},user_b.eq.${userId}`);
  if (convError) return json({ error: 'conversations_lookup_failed' }, 500);
  for (const c of conversations ?? []) {
    for (const participant of [c.user_a, c.user_b]) {
      const ok = await emptyFolder(admin, CHAT_BUCKET, `${c.id}/${participant}`);
      if (!ok) return json({ error: 'chat_storage_remove_failed' }, 500);
    }
  }

  // 3) Profilové fotky v Storage.
  if (!(await emptyFolder(admin, BUCKET, userId))) {
    return json({ error: 'storage_remove_failed' }, 500);
  }

  // 4) Používateľ – kaskádovo zmaže profil, polohu, správy, blokácie, nároky, push odbery.
  const { error: deleteError } = await admin.auth.admin.deleteUser(userId);
  if (deleteError) return json({ error: 'delete_failed' }, 500);

  return json({ ok: true });
});
