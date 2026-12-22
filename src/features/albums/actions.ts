'use server';

import { z } from '@/lib/zod';

import {
  ALBUM_PHOTOS_BUCKET,
  AlbumTitleSchema,
  isAlbumPhotoPathFor,
  ShareDurationSchema,
} from '@/features/albums/schemas';
import { type ChatMessage, MESSAGE_COLUMNS } from '@/features/chat/messages-cache';
import { type ActionError, UuidSchema } from '@/lib/action-result';
import { fromDbError } from '@/lib/db-error';
import { createClient, getUserId } from '@/lib/supabase/server';

export type AlbumError =
  ActionError | 'limit_reached' | 'premium_required' | 'already_requested' | 'no_album';
export type AlbumResult<T = undefined> = { ok: true; data: T } | { ok: false; error: AlbumError };

const ok = <T>(data: T): AlbumResult<T> => ({ ok: true, data });
const fail = (error: AlbumError): AlbumResult<never> => ({ ok: false, error });

/**
 * Chyby albumov: P0413 = limit albumov/fotiek, P0402 = treba Prémium (časovač, zamknutý album),
 * P0409 = žiadosť o prístup už odišla (do 24 h), P0002 = nie je o aký album žiadať.
 */
function fromAlbumDbError(error: { code?: string } | null): AlbumError {
  if (error?.code === 'P0413') return 'limit_reached';
  if (error?.code === 'P0402') return 'premium_required';
  if (error?.code === 'P0409') return 'already_requested';
  if (error?.code === 'P0002') return 'no_album';
  return fromDbError(error, 'albums.fromAlbumDbError');
}

/** Vytvorí album; limit (Free 1 / Prémium 3) vynúti databáza. Vráti id albumu. */
export async function createAlbum(title: unknown): Promise<AlbumResult<string>> {
  const parsed = AlbumTitleSchema.safeParse(title);
  if (!parsed.success) return fail('invalid_input');
  const userId = await getUserId();
  if (!userId) return fail('not_authenticated');

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('private_albums')
    .insert({ user_id: userId, title: parsed.data })
    .select('id')
    .single();
  return error || !data ? fail(fromAlbumDbError(error)) : ok(data.id);
}

const RenameSchema = z.object({ albumId: z.uuid(), title: AlbumTitleSchema });

export async function renameAlbum(input: unknown): Promise<AlbumResult> {
  const parsed = RenameSchema.safeParse(input);
  if (!parsed.success) return fail('invalid_input');
  const userId = await getUserId();
  if (!userId) return fail('not_authenticated');

  const supabase = await createClient();
  const { error } = await supabase
    .from('private_albums')
    .update({ title: parsed.data.title })
    .eq('id', parsed.data.albumId)
    .eq('user_id', userId);
  return error ? fail(fromAlbumDbError(error)) : ok(undefined);
}

/**
 * Zmaže album: riadky (fotky a granty kaskádou, karty v chate sa ukončia triggerom),
 * potom súbory v Storage s reláciou vlastníka. Osirelé súbory zmaže zmazanie účtu.
 */
export async function deleteAlbum(albumId: unknown): Promise<AlbumResult> {
  const parsed = UuidSchema.safeParse(albumId);
  if (!parsed.success) return fail('invalid_input');
  const userId = await getUserId();
  if (!userId) return fail('not_authenticated');

  const supabase = await createClient();
  const { data: photos, error: listError } = await supabase
    .from('private_album_photos')
    .select('storage_path')
    .eq('album_id', parsed.data);
  if (listError) return fail(fromAlbumDbError(listError));

  const { data: deleted, error } = await supabase
    .from('private_albums')
    .delete()
    .eq('id', parsed.data)
    .eq('user_id', userId)
    .select('id')
    .maybeSingle();
  if (error) return fail(fromAlbumDbError(error));
  if (!deleted) return fail('not_allowed');

  const paths = photos.map((p) => p.storage_path);
  if (paths.length > 0) await supabase.storage.from(ALBUM_PHOTOS_BUCKET).remove(paths);
  return ok(undefined);
}

const AddPhotoSchema = z.object({ albumId: z.uuid(), photoPath: z.string().max(200) });

/** Zaeviduje fotku, ktorú klient už nahral (bez EXIF). Limit a pozíciu určí databáza. */
export async function addAlbumPhoto(input: unknown): Promise<AlbumResult> {
  const parsed = AddPhotoSchema.safeParse(input);
  if (!parsed.success) return fail('invalid_input');
  const userId = await getUserId();
  if (!userId) return fail('not_authenticated');
  const { albumId, photoPath } = parsed.data;
  if (!isAlbumPhotoPathFor(photoPath, userId, albumId)) return fail('invalid_input');

  const supabase = await createClient();
  const { error } = await supabase
    .from('private_album_photos')
    .insert({ album_id: albumId, storage_path: photoPath });
  return error ? fail(fromAlbumDbError(error)) : ok(undefined);
}

/** Zmaže fotku z albumu – riadok aj súbor. */
export async function deleteAlbumPhoto(photoId: unknown): Promise<AlbumResult> {
  const parsed = UuidSchema.safeParse(photoId);
  if (!parsed.success) return fail('invalid_input');
  const userId = await getUserId();
  if (!userId) return fail('not_authenticated');

  const supabase = await createClient();
  const { data: photo, error } = await supabase
    .from('private_album_photos')
    .delete()
    .eq('id', parsed.data)
    .select('storage_path')
    .maybeSingle();
  if (error) return fail(fromAlbumDbError(error));
  if (!photo) return fail('not_allowed');

  await supabase.storage.from(ALBUM_PHOTOS_BUCKET).remove([photo.storage_path]);
  return ok(undefined);
}

const ShareSchema = z.object({
  conversationId: z.uuid(),
  albumId: z.uuid(),
  duration: ShareDurationSchema,
});

/**
 * Zdieľa album v konverzácii. Server overí vlastníctvo, konverzáciu, blok a pri časovači
 * Prémium; vráti vloženú kartu (klient ju vloží do cache správ).
 */
export async function shareAlbum(input: unknown): Promise<AlbumResult<ChatMessage>> {
  const parsed = ShareSchema.safeParse(input);
  if (!parsed.success) return fail('invalid_input');
  const userId = await getUserId();
  if (!userId) return fail('not_authenticated');

  const supabase = await createClient();
  const { data: messageId, error } = await supabase.rpc('share_album', {
    p_conversation_id: parsed.data.conversationId,
    p_album_id: parsed.data.albumId,
    p_duration: parsed.data.duration,
  });
  if (error || !messageId) return fail(fromAlbumDbError(error));

  const { data, error: readError } = await supabase
    .from('messages')
    .select(MESSAGE_COLUMNS)
    .eq('id', messageId)
    .single();
  return readError || !data ? fail(fromAlbumDbError(readError)) : ok(data);
}

const RevokeSchema = z.object({ albumId: z.uuid(), userId: z.uuid() });

/** Odoberie prístup; karty v konverzácii sa zmenia na „Prístup bol odobratý“ (Realtime). */
export async function revokeAlbumAccess(input: unknown): Promise<AlbumResult> {
  const parsed = RevokeSchema.safeParse(input);
  if (!parsed.success) return fail('invalid_input');
  if (!(await getUserId())) return fail('not_authenticated');

  const supabase = await createClient();
  const { error } = await supabase.rpc('revoke_album_access', {
    p_album_id: parsed.data.albumId,
    p_user_id: parsed.data.userId,
  });
  return error ? fail(fromAlbumDbError(error)) : ok(undefined);
}

/**
 * Žiadosť o prístup k albumom človeka z profilu – karta v chate (iba RPC; server overí blok,
 * viditeľnosť albumov a limity: 1× za 24 h tomu istému, max. 20 za hodinu). Vráti ID konverzácie.
 */
export async function requestAlbumAccess(userId: unknown): Promise<AlbumResult<string>> {
  const parsed = UuidSchema.safeParse(userId);
  if (!parsed.success) return fail('invalid_input');
  if (!(await getUserId())) return fail('not_authenticated');

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('request_album_access', { p_user_id: parsed.data });
  return error || !data ? fail(fromAlbumDbError(error)) : ok(data);
}

/** Vlastník potichu zavrie žiadosť (žiadateľ odmietnutie nerozozná od zdieľania). */
export async function dismissAlbumRequest(messageId: unknown): Promise<AlbumResult> {
  const parsed = UuidSchema.safeParse(messageId);
  if (!parsed.success) return fail('invalid_input');
  if (!(await getUserId())) return fail('not_authenticated');

  const supabase = await createClient();
  const { error } = await supabase.rpc('dismiss_album_request', { p_message_id: parsed.data });
  return error ? fail(fromAlbumDbError(error)) : ok(undefined);
}

/** Ukazovať moje albumy (zamknuté dlaždice) na profile – predvolene áno. */
export async function setShowAlbums(show: unknown): Promise<AlbumResult> {
  const parsed = z.boolean().safeParse(show);
  if (!parsed.success) return fail('invalid_input');
  const userId = await getUserId();
  if (!userId) return fail('not_authenticated');

  const supabase = await createClient();
  const { error } = await supabase
    .from('profiles')
    .update({ show_albums: parsed.data })
    .eq('id', userId);
  return error ? fail(fromAlbumDbError(error)) : ok(undefined);
}
