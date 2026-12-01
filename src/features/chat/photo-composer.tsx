'use client';

import { Lock } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { type ChangeEvent, useEffect, useRef, useState } from 'react';

import { useSendPhoto } from '@/features/chat/api';
import { CHAT_PHOTO_MAX_INPUT_BYTES, VIEW_ONCE_SECONDS } from '@/features/chat/photo-path';
import { usePremium } from '@/features/premium/use-premium';
import { stripMetadataAndResize } from '@/lib/platform/images';

type PhotoError =
  'notImage' | 'unsupported' | 'tooLarge' | 'rateLimited' | 'premiumRequired' | 'failed';

const MAX_INPUT_MB = CHAT_PHOTO_MAX_INPUT_BYTES / 1024 / 1024;

/**
 * Tlačidlo „Pridať fotku“ + náhľad pred odoslaním. Fotka sa prekóduje cez canvas
 * (bez EXIF/GPS) ešte pred náhľadom – pôvodný súbor zo zariadenia sa nikdy nenahráva.
 */
export function PhotoComposer({
  conversationId,
  userId,
  disabled,
}: {
  conversationId: string;
  userId: string;
  disabled: boolean;
}) {
  const t = useTranslations('chat.photo');
  const tOnce = useTranslations('chat.viewOnce');
  const inputRef = useRef<HTMLInputElement>(null);
  const send = useSendPhoto(conversationId, userId);
  const [preparing, setPreparing] = useState(false);
  const [clean, setClean] = useState<Blob | null>(null);
  const [error, setError] = useState<PhotoError | null>(null);
  const [viewOnce, setViewOnce] = useState(false);
  const premium = usePremium();
  const isPremium = premium.data === true;
  const previewUrl = useObjectUrl(clean);

  const onFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = ''; // rovnaký súbor sa dá vybrať znova
    if (!file) return;
    if (!file.type.startsWith('image/')) return setError('notImage');
    if (file.size > CHAT_PHOTO_MAX_INPUT_BYTES) return setError('tooLarge');
    setError(null);
    setPreparing(true);
    try {
      setClean(await stripMetadataAndResize(file));
    } catch (e) {
      setError(e instanceof Error && e.message === 'decode_failed' ? 'unsupported' : 'failed');
    } finally {
      setPreparing(false);
    }
  };

  const onSend = () => {
    if (!clean) return;
    send.mutate(
      { clean, viewOnce: isPremium && viewOnce },
      {
        onSuccess: () => {
          setClean(null);
          setViewOnce(false);
        },
        onError: (e) => setError(e.code ?? 'failed'),
      },
    );
  };

  const onCancel = () => {
    setClean(null);
    setViewOnce(false);
    send.reset();
  };

  return (
    <>
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={disabled || preparing || send.isPending}
        aria-label={t('attach')}
        aria-busy={preparing}
        className="bg-surface flex size-11 shrink-0 items-center justify-center rounded-2xl disabled:opacity-50">
        {preparing ? (
          <span className="size-5 animate-spin rounded-full border-2 border-current border-t-transparent" />
        ) : (
          <ImageIcon />
        )}
      </button>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(event) => void onFile(event)}
      />

      {error && !clean ? (
        <p role="alert" className="order-first basis-full text-sm text-red-600">
          {t(`errors.${error}`, { max: MAX_INPUT_MB })}
        </p>
      ) : null}

      {clean && previewUrl ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="chat-photo-preview-title"
          className="fixed inset-0 z-50 flex flex-col bg-black/90 px-4 pt-[calc(env(safe-area-inset-top)+1rem)] pb-[calc(env(safe-area-inset-bottom)+1rem)] text-white">
          <h2 id="chat-photo-preview-title" className="text-lg font-semibold">
            {t('previewTitle')}
          </h2>
          <div className="flex min-h-0 flex-1 items-center justify-center py-4">
            {/* Lokálny blob už bez EXIF – nič sa zatiaľ neodoslalo. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewUrl}
              alt={t('alt')}
              className="max-h-full max-w-full rounded-2xl object-contain"
            />
          </div>
          {send.isError ? (
            <p role="alert" className="pb-2 text-sm text-red-300">
              {t(`errors.${send.error.code ?? 'failed'}`, { max: MAX_INPUT_MB })}
            </p>
          ) : null}
          <label className="flex min-h-12 items-center justify-between gap-4 pb-1">
            <span className="flex items-center gap-2 font-semibold">
              {isPremium ? null : <Lock aria-hidden className="size-4" />}
              {tOnce('toggle', { seconds: VIEW_ONCE_SECONDS })}
            </span>
            <input
              type="checkbox"
              role="switch"
              className="accent-accent size-6"
              checked={isPremium && viewOnce}
              disabled={!isPremium || send.isPending}
              onChange={(event) => setViewOnce(event.target.checked)}
            />
          </label>
          <p className="pb-3 text-xs text-white/70">
            {isPremium
              ? viewOnce
                ? tOnce('screenshotHint')
                : t('privacyHint')
              : tOnce('premiumHint')}
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onCancel}
              disabled={send.isPending}
              className="min-h-11 flex-1 rounded-2xl bg-white/15 px-4 font-semibold disabled:opacity-50">
              {t('cancel')}
            </button>
            <button
              type="button"
              onClick={onSend}
              disabled={send.isPending}
              aria-busy={send.isPending}
              className="bg-brand min-h-11 flex-1 rounded-2xl px-4 font-semibold disabled:opacity-50">
              {send.isPending ? t('sending') : t('send')}
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}

/** Dočasné blob: URL pre náhľad; po zmene alebo zavretí sa uvoľní. */
function useObjectUrl(blob: Blob | null): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!blob) return;
    const objectUrl = URL.createObjectURL(blob);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- synchronizácia s externým blob: URL
    setUrl(objectUrl);
    return () => {
      URL.revokeObjectURL(objectUrl);
      setUrl(null);
    };
  }, [blob]);
  return url;
}

function ImageIcon() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className="size-6"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round">
      <rect x="3" y="4" width="18" height="16" rx="3" />
      <circle cx="9" cy="10" r="2" />
      <path d="M21 16l-5-5-9 9" />
    </svg>
  );
}
