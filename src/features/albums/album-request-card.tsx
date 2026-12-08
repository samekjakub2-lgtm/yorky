'use client';

import { Check, Lock } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { useDismissAlbumRequest } from '@/features/albums/api';
import { ShareAlbumSheet } from '@/features/albums/share-album-button';
import type { ChatMessage } from '@/features/chat/messages-cache';

/**
 * Žiadosť o prístup k súkromným albumom (odoslaná jedným ťukom z detailu profilu).
 * Vlastník albumov ju vybaví priamo tu: Zdieľať (panel ako tlačidlo so zámkom) alebo Teraz nie.
 * Žiadateľ vidí vždy iba „Žiadosť odoslaná“ – odmietnutie sa nedá rozlíšiť od zdieľania.
 */
export function AlbumRequestCard({
  message,
  mine,
  conversationId,
}: {
  message: ChatMessage;
  mine: boolean;
  conversationId: string;
}) {
  const t = useTranslations('chat.albumRequest');
  const [shareOpen, setShareOpen] = useState(false);
  const dismiss = useDismissAlbumRequest(conversationId);
  const pending = message.album_request_status === 'pending';

  return (
    <div
      className={`flex w-64 flex-col gap-2 rounded-2xl p-3 ${
        mine ? 'bg-brand text-on-brand' : 'bg-surface'
      }`}>
      <div className="flex items-center gap-3">
        <span
          className={`flex size-11 shrink-0 items-center justify-center rounded-full ${
            mine ? 'bg-white/20' : 'bg-black/5 dark:bg-white/10'
          }`}>
          <Lock aria-hidden className="size-5" />
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="font-semibold">{mine ? t('sentTitle') : t('receivedTitle')}</span>
          <span className={`text-xs ${mine ? 'text-white/80' : 'text-muted'}`}>
            {mine ? t('sentBody') : pending ? t('receivedBody') : t('handled')}
          </span>
        </span>
      </div>

      {!mine && pending ? (
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setShareOpen(true)}
            className="bg-brand text-on-brand min-h-11 flex-1 rounded-xl px-3 text-sm font-semibold">
            {t('share')}
          </button>
          <button
            type="button"
            onClick={() => dismiss.mutate(message)}
            disabled={dismiss.isPending}
            aria-busy={dismiss.isPending}
            className="min-h-11 flex-1 rounded-xl bg-black/5 px-3 text-sm font-semibold disabled:opacity-50 dark:bg-white/10">
            {t('dismiss')}
          </button>
        </div>
      ) : !mine ? (
        <span className="text-muted flex items-center gap-1 text-xs">
          <Check aria-hidden className="size-3.5" />
          {t('handledHint')}
        </span>
      ) : null}
      {dismiss.isError ? (
        <p role="alert" className="text-xs text-red-600">
          {t('failed')}
        </p>
      ) : null}

      {mine ? null : (
        <ShareAlbumSheet
          conversationId={conversationId}
          open={shareOpen}
          onClose={() => setShareOpen(false)}
        />
      )}
    </div>
  );
}
