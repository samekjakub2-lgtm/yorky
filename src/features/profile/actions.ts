'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { getLocale } from 'next-intl/server';
import { z } from '@/lib/zod';

import { recordMyConsents } from '@/features/legal/actions';
import { ConsentInputSchema } from '@/features/legal/schemas';
import { ProfileAttributesSchema } from '@/features/profile/attributes';
import { PromptsSchema } from '@/features/profile/prompts';
import {
  CreateProfileSchema,
  MAX_PHOTOS,
  PhotoPathSchema,
  ProfileDetailsSchema,
} from '@/features/profile/schemas';
import { type ActionResult, fail, ok, UuidSchema } from '@/lib/action-result';
import { fromDbError } from '@/lib/db-error';
import { reportHandledError } from '@/lib/monitoring/report-error';
import { readDeviceLocale } from '@/features/locale/server';
import { createClient, getUserId } from '@/lib/supabase/server';

const PROFILE_PHOTOS_BUCKET = 'profile-photos';

const ProfileUpdateSchema = ProfileDetailsSchema.extend({
  ...ProfileAttributesSchema.shape,
  hide_distance: z.boolean(),
  hide_online: z.boolean(),
  email_notifications: z.boolean(),
  is_incognito: z.boolean(), // server overí prémium (trigger enforce_premium_features)
  locale: z.enum(['sk', 'cs']),
  prompts: PromptsSchema,
}).partial();

const OnboardingSchema = CreateProfileSchema.extend({ consents: ConsentInputSchema });

/**
 * Onboarding: najprv zapíše súhlasy (vek 18+, VOP, zásady, čl. 9 GDPR), potom vytvorí
 * profil (meno, dátum narodenia). Vek 18+ aj existenciu súhlasov overí aj DB trigger.
 */
export async function createMyProfile(input: unknown): Promise<ActionResult> {
  const parsed = OnboardingSchema.safeParse(input);
  if (!parsed.success) return fail('invalid_input');
  const userId = await getUserId();
  if (!userId) return fail('not_authenticated');

  const consents = await recordMyConsents(parsed.data.consents);
  if (!consents.ok) return consents;

  const supabase = await createClient();
  const locale = await getLocale();
  // Ručná voľba z prepínača (pred onboardingom profil neexistoval, kam ju uložiť).
  const preferred_language = await readDeviceLocale();
  const { display_name, birth_date } = parsed.data;
  const { error } = await supabase
    .from('profiles')
    .insert({ id: userId, display_name, birth_date, locale, preferred_language });
  // 23505 = profil už existuje (napr. dvojklik) – pokračuj ďalej.
  if (error && error.code !== '23505') return fail(fromDbError(error, 'profile.createMyProfile'));
  redirect('/onboarding/kroky');
}

export async function updateMyProfile(input: unknown): Promise<ActionResult> {
  const parsed = ProfileUpdateSchema.safeParse(input);
  if (!parsed.success) return fail('invalid_input');
  const userId = await getUserId();
  if (!userId) return fail('not_authenticated');

  const supabase = await createClient();
  const { error } = await supabase.from('profiles').update(parsed.data).eq('id', userId);
  if (error) return fail(fromDbError(error, 'profile.updateMyProfile'));
  revalidatePath('/profile');
  return ok(undefined);
}

/**
 * Zaeviduje fotku, ktorú klient už nahral do Storage (vyčistenú od EXIF).
 * Nová fotka ide vždy na koniec albumu – profilová (prvá) sa tak nikdy nezmení sama od seba.
 * Ak je za poslednou fotkou plno (medzery po zmazaní), poradie sa najprv zhutní.
 */
export async function addMyPhoto(input: unknown): Promise<ActionResult> {
  const parsed = PhotoPathSchema.safeParse(input);
  if (!parsed.success) return fail('invalid_input');
  const userId = await getUserId();
  if (!userId) return fail('not_authenticated');
  if (!parsed.data.startsWith(`${userId}/`)) return fail('not_allowed');

  const supabase = await createClient();
  const { data: photos, error: listError } = await supabase
    .from('profile_photos')
    .select('id, position')
    .eq('user_id', userId)
    .order('position');
  if (listError) return fail(fromDbError(listError, 'profile.addMyPhoto'));
  if (photos.length >= MAX_PHOTOS) return fail('invalid_input');

  const last = photos.at(-1)?.position ?? -1;
  if (last + 1 >= MAX_PHOTOS) {
    const { error: compactError } = await supabase.rpc('reorder_my_photos', {
      p_photo_ids: photos.map((p) => p.id),
    });
    if (compactError) return fail(fromDbError(compactError, 'profile.addMyPhoto'));
  }
  const position = last + 1 >= MAX_PHOTOS ? photos.length : last + 1;

  const { error } = await supabase
    .from('profile_photos')
    .insert({ user_id: userId, storage_path: parsed.data, position });
  if (error) return fail(fromDbError(error, 'profile.addMyPhoto'));
  return ok(undefined);
}

const PhotoOrderSchema = z.array(UuidSchema).min(1).max(MAX_PHOTOS);

/**
 * Nové poradie VŠETKÝCH mojich fotiek (prvá = profilová). Úplnosť a vlastníctvo overí
 * RPC `reorder_my_photos` (cudzie či chýbajúce ID → invalid_input).
 */
export async function reorderMyPhotos(input: unknown): Promise<ActionResult> {
  const parsed = PhotoOrderSchema.safeParse(input);
  if (!parsed.success) return fail('invalid_input');
  const userId = await getUserId();
  if (!userId) return fail('not_authenticated');

  const supabase = await createClient();
  const { error } = await supabase.rpc('reorder_my_photos', { p_photo_ids: parsed.data });
  if (error) return fail(fromDbError(error, 'profile.reorderMyPhotos'));
  return ok(undefined);
}

/** Zmaže vlastnú fotku – riadok aj súbor v Storage. */
export async function deleteMyPhoto(input: unknown): Promise<ActionResult> {
  const parsed = UuidSchema.safeParse(input);
  if (!parsed.success) return fail('invalid_input');
  const userId = await getUserId();
  if (!userId) return fail('not_authenticated');

  const supabase = await createClient();
  const { data: photo, error } = await supabase
    .from('profile_photos')
    .delete()
    .eq('id', parsed.data)
    .eq('user_id', userId)
    .select('storage_path')
    .maybeSingle();
  if (error) return fail(fromDbError(error, 'profile.deleteMyPhoto'));
  if (!photo) return fail('not_allowed');

  // Súbor zmažeme až po riadku – osirelý súbor (ak by to zlyhalo) zmaže delete-account.
  await supabase.storage.from(PROFILE_PHOTOS_BUCKET).remove([photo.storage_path]);
  return ok(undefined);
}

/** Úplné zmazanie účtu cez Edge Function (fotky, dáta, Stripe predplatné). */
export async function deleteMyAccount(): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.functions.invoke('delete-account', { method: 'POST' });
  if (error) {
    reportHandledError('delete_account_failed', 'profile.deleteMyAccount');
    return fail('generic');
  }
  await supabase.auth.signOut();
  redirect('/sign-in');
}
