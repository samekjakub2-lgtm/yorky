'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

import { Photo } from '@/components/photo';
import { useChatPhotoUrl } from '@/features/chat/api';

/**
 * Fotka v chate. Prijatá fotka je diskrétne rozmazaná, kým na ňu používateľ neťukne
 * („Zobraziť fotku“). Odkrytie platí iba kým je chat otvorený – nič sa neukladá.
 * Ťuk na odkrytú fotku ju otvorí na celú obrazovku.
 */
export function ChatPhoto({ path, mine }: { path: string; mine: boolean }) {
  const t = useTranslations('chat.photo');
  const url = useChatPhotoUrl(path);
  const [revealed, setRevealed] = useState(mine);
  const [fullscreen, setFullscreen] = useState(false);

  return (
    <>
      <div className="bg-surface relative h-72 w-56 overflow-hidden rounded-2xl">
        {url.data ? (
          <Photo
            src={url.data}
            alt={revealed ? t('alt') : ''}
            className={revealed ? '' : 'scale-110 blur-2xl'}
          />
        ) : url.isError ? (
          <p className="text-muted flex size-full items-center justify-center p-3 text-center text-sm">
            {t('errors.loadFailed')}
          </p>
        ) : (
          <span className="flex size-full items-center justify-center">
            <span className="size-6 animate-spin rounded-full border-2 border-current border-t-transparent opacity-50" />
          </span>
        )}

        {url.data && !revealed ? (
          <button
            type="button"
            onClick={() => setRevealed(true)}
            className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/20 text-sm font-semibold text-white">
            <span className="flex size-11 items-center justify-center rounded-full bg-black/50">
              <EyeIcon />
            </span>
            {t('reveal')}
          </button>
        ) : null}

        {url.data && revealed ? (
          <button
            type="button"
            onClick={() => setFullscreen(true)}
            aria-label={t('open')}
            className="absolute inset-0"
          />
        ) : null}
      </div>

      {fullscreen && url.data ? (
        <PhotoLightbox src={url.data} onClose={() => setFullscreen(false)} />
      ) : null}
    </>
  );
}

function PhotoLightbox({ src, onClose }: { src: string; onClose: () => void }) {
  const t = useTranslations('chat.photo');

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('alt')}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={t('alt')}
        referrerPolicy="no-referrer"
        draggable={false}
        className="max-h-full max-w-full object-contain"
      />
      <button
        type="button"
        onClick={onClose}
        aria-label={t('close')}
        autoFocus
        className="absolute top-[calc(env(safe-area-inset-top)+0.5rem)] right-2 flex size-11 items-center justify-center rounded-full bg-white/20 text-2xl text-white">
        <span aria-hidden>×</span>
      </button>
    </div>
  );
}

function EyeIcon() {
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
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}
