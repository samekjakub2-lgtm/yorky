'use server';

import { z } from '@/lib/zod';

import { type ActionError, type ActionResult, fail, ok, UuidSchema } from '@/lib/action-result';
import { fromDbError } from '@/lib/db-error';
import { type ChatMessage, MESSAGE_COLUMNS } from '@/features/chat/messages-cache';
import {
  CHAT_PHOTOS_BUCKET,
  isChatPhotoPathFor,
  VIEW_ONCE_URL_TTL_SECONDS,
} from '@/features/chat/photo-path';
import { isChatVoicePathFor, VOICE_MAX_MS, VOICE_MIN_MS } from '@/features/chat/voice-path';
import { createClient, getUserId } from '@/lib/supabase/server';

const MessageSchema = z.object({
  conversationId: z.uuid(),
  body: z.string().trim().min(1).max(2000),
});

const PhotoMessageSchema = z.object({
  conversationId: z.uuid(),
  photoPath: z.string().max(200),
  viewOnce: z.boolean().default(false),
});

const VoiceMessageSchema = z.object({
  conversationId: z.uuid(),
  voicePath: z.string().max(200),
  durationMs: z.number().int().min(VOICE_MIN_MS).max(VOICE_MAX_MS),
});

/** Chyby prémiových funkcií chatu: P0402 = treba Prémium, P0410 = jednorazová fotka už otvorená. */
export type ChatError = ActionError | 'premium_required' | 'already_viewed';
export type ChatResult<T = undefined> = { ok: true; data: T } | { ok: false; error: ChatError };

function chatFail(error: { code?: string } | null): { ok: false; error: ChatError } {
  if (error?.code === 'P0402') return { ok: false, error: 'premium_required' };
  if (error?.code === 'P0410') return { ok: false, error: 'already_viewed' };
  return { ok: false, error: fromDbError(error, 'chat.chatFail') };
}

/** Odošle textovú správu a vráti uložený riadok (klient ho vloží do cache). */
export async function sendMessage(input: unknown): Promise<ActionResult<ChatMessage>> {
  const parsed = MessageSchema.safeParse(input);
  if (!parsed.success) return fail('invalid_input');
  const userId = await getUserId();
  if (!userId) return fail('not_authenticated');

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('messages')
    .insert({
      conversation_id: parsed.data.conversationId,
      sender_id: userId,
      body: parsed.data.body,
    })
    .select(MESSAGE_COLUMNS)
    .single();
  return error || !data ? fail(fromDbError(error, 'chat.sendMessage')) : ok(data);
}

/**
 * Odošle fotku, ktorú klient už nahral (bez EXIF) do bucketu chat-photos.
 * Cestu overuje aj DB (konverzácia + odosielateľ, súbor musí existovať, rate limit);
 * jednorazovú fotku (once/) iba s Prémiom – overí to databáza, nie klient.
 */
export async function sendPhotoMessage(input: unknown): Promise<ChatResult<ChatMessage>> {
  const parsed = PhotoMessageSchema.safeParse(input);
  if (!parsed.success) return fail('invalid_input');
  const userId = await getUserId();
  if (!userId) return fail('not_authenticated');
  const { conversationId, photoPath, viewOnce } = parsed.data;
  if (!isChatPhotoPathFor(photoPath, conversationId, userId, viewOnce)) {
    return fail('invalid_input');
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('messages')
    .insert({
      conversation_id: conversationId,
      sender_id: userId,
      photo_path: photoPath,
      view_once: viewOnce,
    })
    .select(MESSAGE_COLUMNS)
    .single();
  return error || !data ? chatFail(error) : ok(data);
}

/**
 * Odošle hlasovku, ktorú klient už nahral do bucketu chat-voice. Cestu overuje aj DB
 * (konverzácia + odosielateľ, súbor musí existovať, rate limit 30/hod, dĺžka 1–60 s).
 */
export async function sendVoiceMessage(input: unknown): Promise<ActionResult<ChatMessage>> {
  const parsed = VoiceMessageSchema.safeParse(input);
  if (!parsed.success) return fail('invalid_input');
  const userId = await getUserId();
  if (!userId) return fail('not_authenticated');
  const { conversationId, voicePath, durationMs } = parsed.data;
  if (!isChatVoicePathFor(voicePath, conversationId, userId)) return fail('invalid_input');

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('messages')
    .insert({
      conversation_id: conversationId,
      sender_id: userId,
      voice_path: voicePath,
      voice_duration_ms: durationMs,
    })
    .select(MESSAGE_COLUMNS)
    .single();
  return error || !data ? fail(fromDbError(error, 'chat.sendVoiceMessage')) : ok(data);
}

/**
 * Príjemca otvorí jednorazovú fotku: RPC ju označí ako otvorenú (dá sa iba raz) a podpíše
 * URL na 10 s – s reláciou používateľa, takže o prístupe rozhoduje Storage politika.
 */
export async function openViewOnce(messageId: unknown): Promise<ChatResult<string>> {
  const parsed = UuidSchema.safeParse(messageId);
  if (!parsed.success) return fail('invalid_input');
  if (!(await getUserId())) return fail('not_authenticated');

  const supabase = await createClient();
  const { data: path, error } = await supabase.rpc('open_view_once', {
    p_message_id: parsed.data,
  });
  if (error || !path) return chatFail(error);
  const { data: signed, error: signError } = await supabase.storage
    .from(CHAT_PHOTOS_BUCKET)
    .createSignedUrl(path, VIEW_ONCE_URL_TTL_SECONDS);
  return signError || !signed ? fail('generic') : ok(signed.signedUrl);
}

/** Po 10 s alebo zatvorení náhľadu: fotka zmizne (súbor zmaže fronta purge-storage). */
export async function finishViewOnce(messageId: unknown): Promise<ChatResult> {
  const parsed = UuidSchema.safeParse(messageId);
  if (!parsed.success) return fail('invalid_input');
  if (!(await getUserId())) return fail('not_authenticated');

  const supabase = await createClient();
  const { error } = await supabase.rpc('finish_view_once', { p_message_id: parsed.data });
  return error ? chatFail(error) : ok(undefined);
}

/**
 * Zmazať pre oboch (Prémium): server overí vlastníctvo a Prémium, vymaže text/prílohu
 * a vráti neutrálny záznam (druhej strane príde cez Realtime).
 */
export async function unsendMessage(messageId: unknown): Promise<ChatResult<ChatMessage>> {
  const parsed = UuidSchema.safeParse(messageId);
  if (!parsed.success) return fail('invalid_input');
  if (!(await getUserId())) return fail('not_authenticated');

  const supabase = await createClient();
  const { error } = await supabase.rpc('unsend_message', { p_message_id: parsed.data });
  if (error) return chatFail(error);
  const { data, error: readError } = await supabase
    .from('messages')
    .select(MESSAGE_COLUMNS)
    .eq('id', parsed.data)
    .single();
  return readError || !data ? chatFail(readError) : ok(data);
}

/** Začne (alebo vráti existujúcu) konverzáciu. */
export async function startConversation(otherUserId: unknown): Promise<ActionResult<string>> {
  const parsed = UuidSchema.safeParse(otherUserId);
  if (!parsed.success) return fail('invalid_input');
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('start_conversation', { p_other: parsed.data });
  return error || !data ? fail(fromDbError(error, 'chat.startConversation')) : ok(data);
}

/** Označí prijaté správy v konverzácii ako prečítané (RLS: iba príjemca, iba stĺpec read_at). */
export async function markConversationRead(conversationId: unknown): Promise<ActionResult> {
  const parsed = UuidSchema.safeParse(conversationId);
  if (!parsed.success) return fail('invalid_input');
  const userId = await getUserId();
  if (!userId) return fail('not_authenticated');

  const supabase = await createClient();
  const { error } = await supabase
    .from('messages')
    .update({ read_at: new Date().toISOString() })
    .eq('conversation_id', parsed.data)
    .neq('sender_id', userId)
    .is('read_at', null);
  return error ? fail(fromDbError(error, 'chat.markConversationRead')) : ok(undefined);
}

const ArchiveSchema = z.object({ conversationId: z.uuid(), archived: z.boolean() });
const DeleteConversationSchema = z.object({
  conversationId: z.uuid(),
  revokeAlbums: z.boolean(),
});

/** Archivuje chat iba pre mňa (alebo ho vráti z archívu). Nová správa ho z archívu vytiahne. */
export async function setConversationArchived(input: unknown): Promise<ActionResult> {
  const parsed = ArchiveSchema.safeParse(input);
  if (!parsed.success) return fail('invalid_input');
  if (!(await getUserId())) return fail('not_authenticated');

  const supabase = await createClient();
  const { error } = await supabase.rpc('set_conversation_archived', {
    p_conversation_id: parsed.data.conversationId,
    p_archived: parsed.data.archived,
  });
  return error ? fail(fromDbError(error, 'chat.setConversationArchived')) : ok(undefined);
}

/**
 * Zmaže chat iba pre mňa – staré správy a súbory skryje RLS, druhá strana o nič nepríde.
 * Voliteľne zruší druhej strane prístup k mojim albumom.
 */
export async function deleteConversationForMe(input: unknown): Promise<ActionResult> {
  const parsed = DeleteConversationSchema.safeParse(input);
  if (!parsed.success) return fail('invalid_input');
  if (!(await getUserId())) return fail('not_authenticated');

  const supabase = await createClient();
  const { error } = await supabase.rpc('delete_conversation_for_me', {
    p_conversation_id: parsed.data.conversationId,
    p_revoke_albums: parsed.data.revokeAlbums,
  });
  return error ? fail(fromDbError(error, 'chat.deleteConversationForMe')) : ok(undefined);
}
