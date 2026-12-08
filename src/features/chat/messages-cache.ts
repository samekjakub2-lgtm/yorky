import type { InfiniteData } from '@tanstack/react-query';
import { z } from '@/lib/zod';

/** Počet správ na jednu stránku (prvé načítanie aj každé dočítanie starších). */
export const MESSAGES_PAGE_SIZE = 50;

/** Stĺpce správy, ktoré klient číta (RLS: iba účastníci konverzácie bez bloku). */
export const MESSAGE_COLUMNS =
  'id, sender_id, body, photo_path, album_id, album_expires_at, album_revoked_at, view_once, view_once_opened_at, voice_path, voice_duration_ms, album_request_status, deleted_at, created_at, read_at';

export const ChatMessageSchema = z.object({
  id: z.uuid(),
  sender_id: z.uuid(),
  body: z.string().nullable(),
  photo_path: z.string().nullable(),
  // Karta súkromného albumu (vkladá iba RPC share_album). Staršie riadky z Realtime
  // ich môžu mať vynechané – preto default null.
  album_id: z.string().nullable().default(null),
  album_expires_at: z.string().nullable().default(null),
  album_revoked_at: z.string().nullable().default(null),
  // Jednorazová fotka (Prémium) a Unsend – „Fotka zmizla“ / „Správa bola zmazaná“.
  view_once: z.boolean().default(false),
  view_once_opened_at: z.string().nullable().default(null),
  deleted_at: z.string().nullable().default(null),
  // Hlasovka – súbor v privátnom buckete chat-voice, dĺžka v ms.
  voice_path: z.string().nullable().default(null),
  voice_duration_ms: z.number().nullable().default(null),
  // Žiadosť o prístup k albumom (iba RPC request_album_access): pending → closed
  // (zdieľané alebo potichu zavreté – žiadateľ to nerozlíši).
  album_request_status: z.string().nullable().default(null),
  created_at: z.string(),
  read_at: z.string().nullable(),
});
export type ChatMessage = z.infer<typeof ChatMessageSchema>;

/** Kurzor = najstaršia načítaná správa; (created_at, id) je jednoznačné aj pri zhode času. */
export type MessageCursor = Pick<ChatMessage, 'created_at' | 'id'>;

/** Jedna stránka správ – zoradené od najnovšej. */
export type MessagePage = { messages: ChatMessage[]; nextCursor: MessageCursor | null };
export type MessagesData = InfiniteData<MessagePage, MessageCursor | null>;

/**
 * Filter PostgREST `or` pre správy staršie ako kurzor:
 * created_at < c.created_at OR (created_at = c.created_at AND id < c.id).
 * Hodnoty sú v úvodzovkách (čas obsahuje `:` a `+`).
 */
export function olderThanFilter(cursor: MessageCursor): string {
  const at = `"${cursor.created_at}"`;
  return `created_at.lt.${at},and(created_at.eq.${at},id.lt.${cursor.id})`;
}

/**
 * Zo zoznamu načítaného s limitom `pageSize + 1` (od najnovšej) zostaví stránku.
 * Nadbytočná správa iba prezradí, či existujú ešte staršie.
 */
export function toMessagePage(rows: ChatMessage[], pageSize = MESSAGES_PAGE_SIZE): MessagePage {
  const hasMore = rows.length > pageSize;
  const messages = hasMore ? rows.slice(0, pageSize) : rows;
  const oldest = messages.at(-1);
  return {
    messages,
    nextCursor: hasMore && oldest ? { created_at: oldest.created_at, id: oldest.id } : null,
  };
}

/** Novšia skôr: podľa created_at, pri zhode podľa id (rovnako ako dotaz na server). */
function isNewer(a: MessageCursor, b: MessageCursor): boolean {
  const at = Date.parse(a.created_at);
  const bt = Date.parse(b.created_at);
  return at === bt ? a.id > b.id : at > bt;
}

/**
 * Vloží novú správu (z Realtime alebo z odpovede po odoslaní) do cache, alebo
 * prepíše existujúcu (napr. zmena read_at). Bez opätovného sťahovania všetkých stránok.
 */
export function upsertMessage(
  data: MessagesData | undefined,
  message: ChatMessage,
): MessagesData | undefined {
  if (!data || data.pages.length === 0) return data;

  const exists = data.pages.some((page) => page.messages.some((m) => m.id === message.id));
  if (exists) {
    return {
      ...data,
      pages: data.pages.map((page) => ({
        ...page,
        messages: page.messages.map((m) => (m.id === message.id ? message : m)),
      })),
    };
  }

  const [first, ...rest] = data.pages;
  if (!first) return data;
  const index = first.messages.findIndex((m) => isNewer(message, m));
  const messages =
    index === -1
      ? [...first.messages, message]
      : [...first.messages.slice(0, index), message, ...first.messages.slice(index)];
  return { ...data, pages: [{ ...first, messages }, ...rest] };
}

/** Všetky načítané správy chronologicky (najstaršia hore) – poradie pre UI. */
export function chronological(data: { pages: MessagePage[] } | undefined): ChatMessage[] {
  if (!data) return [];
  return data.pages.flatMap((page) => page.messages).reverse();
}
