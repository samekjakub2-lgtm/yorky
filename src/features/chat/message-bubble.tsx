'use client';

import { Ban, Lock, MoreHorizontal, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { BottomSheet } from '@/components/bottom-sheet';
import { Button } from '@/components/button';
import { AlbumCard } from '@/features/albums/album-card';
import { AlbumRequestCard } from '@/features/albums/album-request-card';
import { useUnsendMessage } from '@/features/chat/api';
import { ChatPhoto } from '@/features/chat/chat-photo';
import type { ChatMessage } from '@/features/chat/messages-cache';
import { VoiceMessage } from '@/features/chat/voice-message';
import { ViewOnceMessage } from '@/features/chat/view-once-photo';
import { usePremium } from '@/features/premium/use-premium';

/**
 * Jedna správa – text, fotka, hlasovka, jednorazová fotka, karta albumu, žiadosť o album alebo záznam
 * „Správa bola zmazaná“ – s časom a prípadne „Prečítané“. Pri vlastnej správe tlačidlo
 * „⋯“ s voľbou Zmazať pre oboch (Prémium; nie hover-only, funguje aj dotykom).
 */
export function MessageBubble({
  message,
  mine,
  meta,
  partnerId,
  conversationId,
}: {
  message: ChatMessage;
  mine: boolean;
  meta: string;
  partnerId: string | null;
  conversationId: string;
}) {
  const t = useTranslations('chat');
  const deleted = message.deleted_at !== null;

  return (
    <div className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
      <div className={`flex max-w-full items-center gap-1 ${mine ? 'flex-row-reverse' : ''}`}>
        {deleted ? (
          <p className="bg-surface text-muted flex items-center gap-2 rounded-2xl px-3 py-2 text-sm italic">
            <Ban aria-hidden className="size-4 shrink-0" />
            {t('unsend.deleted')}
          </p>
        ) : message.view_once ? (
          <ViewOnceMessage message={message} mine={mine} />
        ) : message.voice_path ? (
          <VoiceMessage
            path={message.voice_path}
            durationMs={message.voice_duration_ms ?? 0}
            mine={mine}
          />
        ) : message.photo_path ? (
          <ChatPhoto path={message.photo_path} mine={mine} />
        ) : message.album_id || message.album_revoked_at ? (
          <AlbumCard message={message} mine={mine} partnerId={partnerId} />
        ) : message.album_request_status ? (
          <AlbumRequestCard message={message} mine={mine} conversationId={conversationId} />
        ) : (
          <p
            className={`max-w-[80vw] rounded-2xl px-3 py-2 break-words whitespace-pre-wrap sm:max-w-md ${
              mine ? 'bg-brand text-on-brand' : 'bg-surface'
            }`}>
            {message.body}
          </p>
        )}
        {mine && !deleted ? (
          <UnsendButton messageId={message.id} conversationId={conversationId} />
        ) : null}
      </div>
      <span className="text-muted px-1 text-[11px]">{meta}</span>
    </div>
  );
}

function UnsendButton({
  messageId,
  conversationId,
}: {
  messageId: string;
  conversationId: string;
}) {
  const t = useTranslations('chat.unsend');
  const premium = usePremium();
  const isPremium = premium.data === true;
  const unsend = useUnsendMessage(conversationId);
  const [open, setOpen] = useState(false);

  const close = () => {
    setOpen(false);
    unsend.reset();
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t('menu')}
        className="text-muted flex size-11 shrink-0 items-center justify-center rounded-full">
        <MoreHorizontal aria-hidden className="size-5" />
      </button>
      <BottomSheet
        open={open}
        title={t('title')}
        closeLabel={t('close')}
        onClose={close}
        footer={
          isPremium ? (
            <>
              <Button variant="secondary" onClick={close}>
                {t('cancel')}
              </Button>
              <Button
                variant="danger"
                loading={unsend.isPending}
                onClick={() => unsend.mutate(messageId, { onSuccess: close })}>
                <Trash2 aria-hidden className="mr-2 size-4" />
                {t('confirm')}
              </Button>
            </>
          ) : null
        }>
        <div className="flex flex-col gap-3 pb-2">
          {isPremium ? (
            <p className="text-sm">{t('explain')}</p>
          ) : (
            <p className="flex items-start gap-2 text-sm">
              <Lock aria-hidden className="mt-0.5 size-4 shrink-0" />
              {t('premiumHint')}
            </p>
          )}
          {unsend.isError ? (
            <p role="alert" className="text-sm text-red-600">
              {unsend.error.code === 'premium_required' ? t('premiumHint') : t('failed')}
            </p>
          ) : null}
        </div>
      </BottomSheet>
    </>
  );
}
