// Úplné zmazanie účtu – spoločné pre delete-account (používateľ sám) a admin-delete-user
// (admin pri bane s okamžitým zmazaním dát): Stripe zákazník (zruší predplatné), chatové
// fotky a hlasovky OBOCH strán každej konverzácie (aj jednorazové fotky v once/), profilové fotky, súkromné albumy, overovacie selfie a auth.users (zvyšok – profil,
// poloha, správy, lajky, nahlásenia, push odbery… – zmaže ON DELETE CASCADE).
//
// Secrets: STRIPE_SECRET_KEY (voliteľné – bez neho sa krok Stripe preskočí, ak účet nemá zákazníka).
import type { createAdminClient } from './supabase-admin.ts';

const BUCKET = 'profile-photos';
const CHAT_BUCKET = 'chat-photos';
const VOICE_BUCKET = 'chat-voice';
const ALBUM_BUCKET = 'album-photos';
const VERIFICATION_BUCKET = 'verification-selfies';
const STORIES_BUCKET = 'stories';

type AdminClient = ReturnType<typeof createAdminClient>;

export type DeleteUserResult = { ok: true } | { ok: false; error: string; status: number };

/**
 * Zmaže všetky súbory v priečinku vrátane podpriečinkov (po dávkach po 100). Storage `list`
 * nie je rekurzívny: podpriečinok (napr. once/ s jednorazovými fotkami) má `id` null.
 * false = chyba.
 */
async function emptyFolder(admin: AdminClient, bucket: string, folder: string): Promise<boolean> {
  for (;;) {
    const { data: entries, error } = await admin.storage.from(bucket).list(folder, { limit: 100 });
    if (error) return false;
    const files = (entries ?? []).filter((e) => e.id !== null);
    const folders = (entries ?? []).filter((e) => e.id === null);
    for (const sub of folders) {
      if (!(await emptyFolder(admin, bucket, `${folder}/${sub.name}`))) return false;
    }
    if (files.length === 0) return true;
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

  // 2) Chatové fotky a hlasovky – zmazaním účtu zmiznú jeho konverzácie (kaskáda) aj so správami
  //    druhej strany, preto mažeme súbory OBOCH účastníkov každej jeho konverzácie.
  const { data: conversations, error: convError } = await admin
    .from('conversations')
    .select('id, user_a, user_b')
    .or(`user_a.eq.${userId},user_b.eq.${userId}`);
  if (convError) return { ok: false, error: 'conversations_lookup_failed', status: 500 };
  for (const c of conversations ?? []) {
    for (const participant of [c.user_a, c.user_b]) {
      const ok = await emptyFolder(admin, CHAT_BUCKET, `${c.id}/${participant}`);
      if (!ok) return { ok: false, error: 'chat_storage_remove_failed', status: 500 };
      const voiceOk = await emptyFolder(admin, VOICE_BUCKET, `${c.id}/${participant}`);
      if (!voiceOk) return { ok: false, error: 'voice_storage_remove_failed', status: 500 };
    }
  }

  // 3) Profilové fotky v Storage.
  if (!(await emptyFolder(admin, BUCKET, userId))) {
    return { ok: false, error: 'storage_remove_failed', status: 500 };
  }

  // 4) Súkromné albumy – "<user_id>/<album_id>/<uuid>.jpg" (aj osirelé súbory).
  if (!(await emptyFolder(admin, ALBUM_BUCKET, userId))) {
    return { ok: false, error: 'album_storage_remove_failed', status: 500 };
  }

  // 5) Overovacie selfie – "<user_id>/<uuid>.jpg" (čakajúca žiadosť alebo neodoslaný súbor).
  if (!(await emptyFolder(admin, VERIFICATION_BUCKET, userId))) {
    return { ok: false, error: 'verification_storage_remove_failed', status: 500 };
  }

  // 6) Príbehy – "<user_id>/<uuid>.jpg" (aktívne aj neodoslané súbory).
  if (!(await emptyFolder(admin, STORIES_BUCKET, userId))) {
    return { ok: false, error: 'stories_storage_remove_failed', status: 500 };
  }

  // 7) Používateľ – kaskádovo zmaže profil, polohu, správy, blokácie, nároky, push odbery,
  //    albumy, ich fotky a prístupy, žiadosti o overenie, príbehy a ich zobrazenia (karty albumov u druhých sa ukončia triggerom).
  const { error: deleteError } = await admin.auth.admin.deleteUser(userId);
  if (deleteError) return { ok: false, error: 'delete_failed', status: 500 };

  return { ok: true };
}
