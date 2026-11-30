'use server';

import { z } from 'zod';

import { type ActionResult, fail, fromDbError, ok, UuidSchema } from '@/lib/action-result';
import { type ChatMessage, MESSAGE_COLUMNS } from '@/features/chat/messages-cache';
import { isChatPhotoPathFor } from '@/features/chat/photo-path';
import { createClient, getUserId } from '@/lib/supabase/server';

const MessageSchema = z.object({
  conversationId: z.uuid(),
  body: z.string().trim().min(1).max(2000),
});

const PhotoMessageSchema = z.object({
  conversationId: z.uuid(),
  photoPath: z.string().max(200),
});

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
  return error || !data ? fail(fromDbError(error)) : ok(data);
}

/**
 * Odošle fotku, ktorú klient už nahral (bez EXIF) do bucketu chat-photos.
 * Cestu overuje aj DB (konverzácia + odosielateľ, súbor musí existovať, rate limit).
 */
export async function sendPhotoMessage(input: unknown): Promise<ActionResult<ChatMessage>> {
  const parsed = PhotoMessageSchema.safeParse(input);
  if (!parsed.success) return fail('invalid_input');
  const userId = await getUserId();
  if (!userId) return fail('not_authenticated');
  const { conversationId, photoPath } = parsed.data;
  if (!isChatPhotoPathFor(photoPath, conversationId, userId)) return fail('invalid_input');

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('messages')
    .insert({ conversation_id: conversationId, sender_id: userId, photo_path: photoPath })
    .select(MESSAGE_COLUMNS)
    .single();
  return error || !data ? fail(fromDbError(error)) : ok(data);
}

/** Začne (alebo vráti existujúcu) konverzáciu. */
export async function startConversation(otherUserId: unknown): Promise<ActionResult<string>> {
  const parsed = UuidSchema.safeParse(otherUserId);
  if (!parsed.success) return fail('invalid_input');
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('start_conversation', { p_other: parsed.data });
  return error || !data ? fail(fromDbError(error)) : ok(data);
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
  return error ? fail(fromDbError(error)) : ok(undefined);
}
