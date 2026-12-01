// Úplné zmazanie účtu – spoločné pre delete-account (používateľ sám) a admin-delete-user
// (admin pri bane s okamžitým zmazaním dát): Stripe zákazník (zruší predplatné), chatové
// fotky OBOCH strán každej konverzácie, profilové fotky, súkromné albumy a auth.users (zvyšok – profil,
// poloha, správy, lajky, nahlásenia, push odbery… – zmaže ON DELETE CASCADE).
//
// Secrets: STRIPE_SECRET_KEY (voliteľné – bez neho sa krok Stripe preskočí, ak účet nemá zákazníka).
import type { createAdminClient } from './supabase-admin.ts';

const BUCKET = 'profile-photos';
const CHAT_BUCKET = 'chat-photos';
const ALBUM_BUCKET = 'album-photos';

type AdminClient = ReturnType<typeof createAdminClient>;

export type DeleteUserResult = { ok: true } | { ok: false; error: string; status: number };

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

export async function deleteUserCompletely(
  admin: AdminClient,
  userId: string,
): Promise<DeleteUserResult> {
  // 1) Stripe – zmazanie zákazníka okamžite zruší jeho predplatné.
  const stripeKey = Deno.env.get('STRIPE_SECRET_KEY');
  const { data: customer, error: customerError } = await admin
    .from('stripe_customers')
    .select('customer_id')
    .eq('user_id', userId)
    .maybeSingle();
  if (customerError) return { ok: false, error: 'stripe_lookup_failed', status: 500 };
  if (customer) {
    if (!stripeKey) return { ok: false, error: 'stripe_not_configured', status: 500 };
    const response = await fetch(
      `https://api.stripe.com/v1/customers/${encodeURIComponent(customer.customer_id)}`,
      { method: 'DELETE', headers: { Authorization: `Bearer ${stripeKey}` } },
    );
    // 404 = zákazník už neexistuje, môžeme pokračovať.
    if (!response.ok && response.status !== 404)
      return { ok: false, error: 'stripe_delete_failed', status: 502 };
  }

  // 2) Chatové fotky – zmazaním účtu zmiznú jeho konverzácie (kaskáda) aj so správami
  //    druhej strany, preto mažeme fotky OBOCH účastníkov každej jeho konverzácie.
  const { data: conversations, error: convError } = await admin
    .from('conversations')
    .select('id, user_a, user_b')
    .or(`user_a.eq.${userId},user_b.eq.${userId}`);
  if (convError) return { ok: false, error: 'conversations_lookup_failed', status: 500 };
  for (const c of conversations ?? []) {
    for (const participant of [c.user_a, c.user_b]) {
      const ok = await emptyFolder(admin, CHAT_BUCKET, `${c.id}/${participant}`);
      if (!ok) return { ok: false, error: 'chat_storage_remove_failed', status: 500 };
    }
  }

  // 3) Profilové fotky v Storage.
  if (!(await emptyFolder(admin, BUCKET, userId))) {
    return { ok: false, error: 'storage_remove_failed', status: 500 };
  }

  // 4) Súkromné albumy – "<user_id>/<album_id>/<uuid>.jpg". Storage list nie je rekurzívny,
  //    preto po priečinkoch albumov (aj tých, ktoré už v DB nie sú – osirelé súbory).
  const { data: albumFolders, error: albumListError } = await admin.storage
    .from(ALBUM_BUCKET)
    .list(userId, { limit: 100 });
  if (albumListError) return { ok: false, error: 'album_storage_list_failed', status: 500 };
  for (const folder of albumFolders ?? []) {
    if (!(await emptyFolder(admin, ALBUM_BUCKET, `${userId}/${folder.name}`))) {
      return { ok: false, error: 'album_storage_remove_failed', status: 500 };
    }
  }

  // 5) Používateľ – kaskádovo zmaže profil, polohu, správy, blokácie, nároky, push odbery,
  //    albumy, ich fotky a prístupy (karty albumov u druhých sa ukončia triggerom).
  const { error: deleteError } = await admin.auth.admin.deleteUser(userId);
  if (deleteError) return { ok: false, error: 'delete_failed', status: 500 };

  return { ok: true };
}
