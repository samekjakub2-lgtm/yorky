'use client';

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import {
  type ChatError,
  deleteConversationForMe,
  markConversationRead,
  sendMessage,
  sendPhotoMessage,
  sendVoiceMessage,
  setConversationArchived,
  startConversation,
  unsendMessage,
} from '@/features/chat/actions';
import {
  type ChatMessage,
  ChatMessageSchema,
  MESSAGE_COLUMNS,
  type MessageCursor,
  type MessagePage,
  type MessagesData,
  MESSAGES_PAGE_SIZE,
  olderThanFilter,
  toMessagePage,
  upsertMessage,
} from '@/features/chat/messages-cache';
import {
  CHAT_PHOTO_URL_STALE_MS,
  CHAT_PHOTO_URL_TTL_SECONDS,
  CHAT_PHOTOS_BUCKET,
  chatPhotoPath,
} from '@/features/chat/photo-path';
import {
  CHAT_VOICE_BUCKET,
  CHAT_VOICE_CACHE_MS,
  CHAT_VOICE_URL_TTL_SECONDS,
  chatVoicePath,
  VOICE_MAX_BYTES,
} from '@/features/chat/voice-path';
import { signalSent } from '@/features/push/prompt-signal';
import type { Recording } from '@/lib/platform/audio-recorder';
import { createClient } from '@/lib/supabase/client';

export const chatKeys = {
  all: ['chat'] as const,
  conversations: ['chat', 'conversations'] as const,
  conversation: (conversationId: string) => ['chat', 'conversation', conversationId] as const,
  messages: (conversationId: string) => ['chat', 'messages', conversationId] as const,
  photoUrl: (path: string) => ['chat', 'photo-url', path] as const,
  voice: (path: string) => ['chat', 'voice', path] as const,
};

type ConversationList = Awaited<ReturnType<typeof fetchConversations>>;

async function fetchConversations() {
  const { data, error } = await createClient().rpc('list_conversations');
  if (error) throw error;
  return data;
}

/** Moje konverzácie (meno druhej strany, náhľad, neprečítané) – cez RPC, nie priamy SELECT profilov. */
export function useConversations() {
  const queryClient = useQueryClient();

  // Realtime – RLS na messages zaručí, že prídu iba správy z mojich konverzácií.
  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel('conversations')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, () =>
        queryClient.invalidateQueries({ queryKey: chatKeys.conversations }),
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [queryClient]);

  return useQuery({
    queryKey: chatKeys.conversations,
    queryFn: fetchConversations,
  });
}

/** Počet neprečítaných správ spolu – odznak na karte Správy v spodnej navigácii. */
export function useUnreadTotal() {
  const queryClient = useQueryClient();

  // Vlastný kanál (zoznam konverzácií má svoj) – zdieľajú iba cache dotazu.
  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel('unread-badge')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, () =>
        queryClient.invalidateQueries({ queryKey: chatKeys.conversations }),
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [queryClient]);

  const { data } = useQuery({
    queryKey: chatKeys.conversations,
    queryFn: fetchConversations,
  });
  return data?.reduce((sum, c) => sum + c.unread_count, 0) ?? 0;
}

/** Hlavička jednej konverzácie; null, ak neexistuje, nie som účastník alebo je blokovaná. */
export function useConversation(conversationId: string) {
  return useQuery({
    queryKey: chatKeys.conversation(conversationId),
    queryFn: async () => {
      const { data, error } = await createClient().rpc('list_conversations', {
        p_conversation_id: conversationId,
      });
      if (error) throw error;
      return data[0] ?? null;
    },
  });
}

/**
 * Správy konverzácie po stránkach (cursor-based): najprv posledných 50, `fetchNextPage`
 * dočíta ďalších 50 starších. Realtime nové správy a zmeny read_at vkladá rovno do cache,
 * takže sa nesťahujú znova všetky načítané stránky.
 */
export function useMessages(conversationId: string) {
  const queryClient = useQueryClient();
  const queryKey = chatKeys.messages(conversationId);

  // Realtime – RLS na messages zaručí, že prídu iba správy z mojich konverzácií.
  // INSERT = nová správa, UPDATE = druhá strana si správy prečítala (read_at).
  useEffect(() => {
    const key = chatKeys.messages(conversationId);
    const supabase = createClient();
    const channel = supabase
      .channel(`messages:${conversationId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'messages',
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload) => {
          const parsed = ChatMessageSchema.safeParse(payload.new);
          if (!parsed.success) {
            void queryClient.invalidateQueries({ queryKey: key });
            return;
          }
          queryClient.setQueryData<MessagesData>(key, (data) => upsertMessage(data, parsed.data));
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [conversationId, queryClient]);

  return useInfiniteQuery({
    queryKey,
    initialPageParam: null as MessageCursor | null,
    getNextPageParam: (lastPage: MessagePage) => lastPage.nextCursor,
    queryFn: async ({ pageParam }): Promise<MessagePage> => {
      let query = createClient()
        .from('messages')
        .select(MESSAGE_COLUMNS)
        .eq('conversation_id', conversationId);
      if (pageParam) query = query.or(olderThanFilter(pageParam));
      const { data, error } = await query
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .limit(MESSAGES_PAGE_SIZE + 1);
      if (error) throw error;
      return toMessagePage(data);
    },
  });
}

/** Po odoslaní vloží uloženú správu do cache (Realtime ju potom už iba prepíše). */
function useAppendSentMessage(conversationId: string) {
  const queryClient = useQueryClient();
  return (message: ChatMessage) => {
    queryClient.setQueryData<MessagesData>(chatKeys.messages(conversationId), (data) =>
      upsertMessage(data, message),
    );
    void queryClient.invalidateQueries({ queryKey: chatKeys.conversations });
  };
}

export function useSendMessage(conversationId: string) {
  const append = useAppendSentMessage(conversationId);
  return useMutation({
    mutationFn: async (body: string) => {
      const result = await sendMessage({ conversationId, body });
      if (!result.ok) throw new Error(result.error);
      return result.data;
    },
    onSuccess: (message) => {
      append(message);
      signalSent();
    },
  });
}

export type SendPhotoError = 'rateLimited' | 'premiumRequired' | 'failed';

/**
 * Odošle už prekódovanú fotku (bez EXIF): upload do privátneho bucketu, potom správa.
 * Jednorazová fotka (Prémium) ide do podpriečinka once/ a prehliadač ju nesmie cachovať.
 * Ak sa správu nepodarí uložiť, nahraný súbor sa hneď zmaže.
 */
export function useSendPhoto(conversationId: string, userId: string) {
  const append = useAppendSentMessage(conversationId);
  return useMutation<
    ChatMessage,
    Error & { code?: SendPhotoError },
    { clean: Blob; viewOnce: boolean }
  >({
    mutationFn: async ({ clean, viewOnce }) => {
      const supabase = createClient();
      const path = chatPhotoPath(conversationId, userId, crypto.randomUUID(), viewOnce);
      const { error: uploadError } = await supabase.storage
        .from(CHAT_PHOTOS_BUCKET)
        .upload(path, clean, {
          contentType: 'image/jpeg',
          upsert: false,
          ...(viewOnce ? { cacheControl: '0' } : {}),
        });
      if (uploadError) throw sendPhotoError(viewOnce ? 'premiumRequired' : 'failed');

      const result = await sendPhotoMessage({ conversationId, photoPath: path, viewOnce });
      if (!result.ok) {
        await supabase.storage.from(CHAT_PHOTOS_BUCKET).remove([path]);
        throw sendPhotoError(
          result.error === 'rate_limited'
            ? 'rateLimited'
            : result.error === 'premium_required'
              ? 'premiumRequired'
              : 'failed',
        );
      }
      return result.data;
    },
    onSuccess: (message) => {
      append(message);
      signalSent();
    },
  });
}

export type SendVoiceError = 'rateLimited' | 'tooLarge' | 'failed';

/**
 * Odošle nahrávku: upload do privátneho bucketu chat-voice, potom správa.
 * Ak sa správu nepodarí uložiť, nahraný súbor sa hneď zmaže.
 */
export function useSendVoice(conversationId: string, userId: string) {
  const append = useAppendSentMessage(conversationId);
  return useMutation<ChatMessage, Error & { code?: SendVoiceError }, Recording>({
    mutationFn: async ({ blob, format, durationMs }) => {
      if (blob.size > VOICE_MAX_BYTES) throw sendVoiceError('tooLarge');
      const supabase = createClient();
      const path = chatVoicePath(conversationId, userId, crypto.randomUUID(), format.extension);
      const { error: uploadError } = await supabase.storage
        .from(CHAT_VOICE_BUCKET)
        .upload(path, blob, { contentType: format.mimeType, upsert: false });
      if (uploadError) throw sendVoiceError('failed');

      const result = await sendVoiceMessage({ conversationId, voicePath: path, durationMs });
      if (!result.ok) {
        await supabase.storage.from(CHAT_VOICE_BUCKET).remove([path]);
        throw sendVoiceError(result.error === 'rate_limited' ? 'rateLimited' : 'failed');
      }
      return result.data;
    },
    onSuccess: (message) => {
      append(message);
      signalSent();
    },
  });
}

function sendVoiceError(code: SendVoiceError): Error & { code: SendVoiceError } {
  return Object.assign(new Error(code), { code });
}

/**
 * Hlasovka ako Blob: podpísané URL (60 s) sa použije iba na stiahnutie a nikde sa neuloží;
 * prehráva sa z blob: adresy (CSP media-src 'self' blob:). Iba v pamäti – nikdy
 * v localStorage ani v cache service workera.
 */
export function useChatVoice(path: string, enabled: boolean) {
  return useQuery({
    queryKey: chatKeys.voice(path),
    enabled,
    staleTime: CHAT_VOICE_CACHE_MS,
    gcTime: CHAT_VOICE_CACHE_MS,
    queryFn: async () => {
      const { data, error } = await createClient()
        .storage.from(CHAT_VOICE_BUCKET)
        .createSignedUrl(path, CHAT_VOICE_URL_TTL_SECONDS);
      if (error) throw error;
      const response = await fetch(data.signedUrl, {
        cache: 'no-store',
        referrerPolicy: 'no-referrer',
      });
      if (!response.ok) throw new Error('voice_download_failed');
      return response.blob();
    },
  });
}

/** Unsend (Prémium) – neutrálny záznam vloží do cache hneď, druhej strane príde cez Realtime. */
export function useUnsendMessage(conversationId: string) {
  const append = useAppendSentMessage(conversationId);
  return useMutation<ChatMessage, Error & { code?: ChatError }, string>({
    mutationFn: async (messageId) => {
      const result = await unsendMessage(messageId);
      if (!result.ok) throw Object.assign(new Error(result.error), { code: result.error });
      return result.data;
    },
    onSuccess: append,
  });
}

function sendPhotoError(code: SendPhotoError): Error & { code: SendPhotoError } {
  return Object.assign(new Error(code), { code });
}

/**
 * Podpísané URL jednej fotky v chate (krátka platnosť, iba v pamäti – nikdy v localStorage
 * ani v cache service workera).
 */
export function useChatPhotoUrl(path: string) {
  return useQuery({
    queryKey: chatKeys.photoUrl(path),
    staleTime: CHAT_PHOTO_URL_STALE_MS,
    gcTime: CHAT_PHOTO_URL_STALE_MS,
    queryFn: async () => {
      const { data, error } = await createClient()
        .storage.from(CHAT_PHOTOS_BUCKET)
        .createSignedUrl(path, CHAT_PHOTO_URL_TTL_SECONDS);
      if (error) throw error;
      return data.signedUrl;
    },
  });
}

export function useMarkConversationRead(conversationId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const result = await markConversationRead(conversationId);
      if (!result.ok) throw new Error(result.error);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: chatKeys.conversations }),
  });
}

/** Otvorí (alebo vytvorí) konverzáciu s používateľom a vráti jej id. */
export function useStartConversation() {
  return useMutation({
    mutationFn: async (otherUserId: string) => {
      const result = await startConversation(otherUserId);
      if (!result.ok) throw new Error(result.error);
      return result.data;
    },
  });
}

/**
 * Archivovať / vrátiť z archívu – iba pre mňa. Zoznam sa prepne hneď (optimisticky),
 * pri chybe sa vráti späť.
 */
export function useSetConversationArchived() {
  const queryClient = useQueryClient();
  return useMutation<
    void,
    Error,
    { conversationId: string; archived: boolean },
    { previous?: ConversationList }
  >({
    mutationFn: async (input) => {
      const result = await setConversationArchived(input);
      if (!result.ok) throw new Error(result.error);
    },
    onMutate: async ({ conversationId, archived }) => {
      await queryClient.cancelQueries({ queryKey: chatKeys.conversations });
      const previous = queryClient.getQueryData<ConversationList>(chatKeys.conversations);
      queryClient.setQueryData<ConversationList>(chatKeys.conversations, (list) =>
        list?.map((c) =>
          c.conversation_id === conversationId ? { ...c, is_archived: archived } : c,
        ),
      );
      return { previous };
    },
    onError: (_error, _input, context) => {
      if (context?.previous) queryClient.setQueryData(chatKeys.conversations, context.previous);
    },
    onSettled: (_data, _error, { conversationId }) => {
      void queryClient.invalidateQueries({ queryKey: chatKeys.conversations });
      void queryClient.invalidateQueries({ queryKey: chatKeys.conversation(conversationId) });
    },
  });
}

/**
 * Zmazať chat pre mňa. Zo zoznamu zmizne hneď; správy z pamäte zahodíme, aby sa po návrate
 * neukázali z cache (server ich už aj tak nevráti).
 */
export function useDeleteConversation() {
  const queryClient = useQueryClient();
  return useMutation<void, Error, { conversationId: string; revokeAlbums: boolean }>({
    mutationFn: async (input) => {
      const result = await deleteConversationForMe(input);
      if (!result.ok) throw new Error(result.error);
    },
    onSuccess: (_data, { conversationId }) => {
      queryClient.setQueryData<ConversationList>(chatKeys.conversations, (list) =>
        list?.filter((c) => c.conversation_id !== conversationId),
      );
      queryClient.removeQueries({ queryKey: chatKeys.messages(conversationId) });
      void queryClient.invalidateQueries({ queryKey: chatKeys.conversations });
      void queryClient.invalidateQueries({ queryKey: chatKeys.conversation(conversationId) });
    },
  });
}
