'use client';

import { Lock } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { BottomSheet } from '@/components/bottom-sheet';
import { Button, buttonClassName } from '@/components/button';
import { useMyAlbums, useShareAlbum } from '@/features/albums/api';
import {
  isAlbumUnlocked,
  type ShareDuration,
  ShareDurationSchema,
} from '@/features/albums/schemas';
import { usePremium } from '@/features/premium/use-premium';

const DURATIONS = ShareDurationSchema.options;

/** Tlačidlo so zámkom v chate → spodný panel: výber albumu a dĺžky prístupu. */
export function ShareAlbumButton({
  conversationId,
  disabled,
}: {
  conversationId: string;
  disabled: boolean;
}) {
  const t = useTranslations('chat.album');
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        disabled={disabled}
        aria-label={t('share')}
        className="bg-surface flex size-11 shrink-0 items-center justify-center rounded-2xl disabled:opacity-50">
        <Lock aria-hidden className="size-5" />
      </button>
      <ShareAlbumSheet conversationId={conversationId} open={open} onClose={() => setOpen(false)} />
    </>
  );
}

/**
 * Spodný panel zdieľania albumu (tlačidlo so zámkom aj karta žiadosti o prístup).
 * Zdieľanie zároveň vybaví otvorené žiadosti druhej strany (server, share_album).
 */
export function ShareAlbumSheet({
  conversationId,
  open,
  onClose,
}: {
  conversationId: string;
  open: boolean;
  onClose: () => void;
}) {
  const t = useTranslations('chat.album');
  const tAlbums = useTranslations('albums');
  const albums = useMyAlbums();
  const premium = usePremium();
  const isPremium = premium.data === true;
  const share = useShareAlbum(conversationId);
  const [selected, setSelected] = useState<string | null>(null);
  const [duration, setDuration] = useState<ShareDuration>('forever');

  const available = (albums.data ?? []).filter(
    (album, index) => isAlbumUnlocked(index, isPremium) && album.photos.length > 0,
  );
  const albumId = selected ?? available[0]?.id ?? null;

  const close = () => {
    onClose();
    share.reset();
  };

  const onShare = () => {
    if (!albumId) return;
    share.mutate({ albumId, duration: isPremium ? duration : 'forever' }, { onSuccess: close });
  };

  return (
    <BottomSheet
      open={open}
      title={t('sheetTitle')}
      closeLabel={t('close')}
      onClose={close}
      footer={
        available.length > 0 ? (
          <Button onClick={onShare} loading={share.isPending} disabled={!albumId}>
            {t('send')}
          </Button>
        ) : null
      }>
      {albums.isPending ? null : available.length === 0 ? (
        <div className="flex flex-col gap-3 pb-2">
          <p className="text-muted text-sm">{t('noAlbums')}</p>
          <Link href="/profile/albumy" className={buttonClassName('secondary')}>
            {t('createLink')}
          </Link>
        </div>
      ) : (
        <div className="flex flex-col gap-5 pb-2">
          <fieldset className="flex flex-col gap-2">
            <legend className="text-muted mb-1 text-sm font-medium">{t('choose')}</legend>
            {available.map((album) => (
              <label
                key={album.id}
                className="bg-surface flex min-h-12 items-center gap-3 rounded-2xl px-4">
                <input
                  type="radio"
                  name="album"
                  className="accent-accent size-5"
                  checked={albumId === album.id}
                  onChange={() => setSelected(album.id)}
                />
                <span className="flex-1 truncate font-semibold">{album.title}</span>
                <span className="text-muted text-xs">
                  {tAlbums('photoCount', { count: album.photos.length })}
                </span>
              </label>
            ))}
          </fieldset>

          <fieldset className="flex flex-col gap-2">
            <legend className="text-muted mb-1 text-sm font-medium">{t('duration')}</legend>
            <div className="flex flex-wrap gap-2">
              {DURATIONS.map((value) => {
                const allowed = isPremium || value === 'forever';
                return (
                  <label
                    key={value}
                    className={`flex min-h-11 items-center gap-2 rounded-full px-4 text-sm ${
                      (isPremium ? duration : 'forever') === value
                        ? 'bg-brand text-on-brand'
                        : 'bg-surface'
                    } ${allowed ? '' : 'opacity-50'}`}>
                    <input
                      type="radio"
                      name="duration"
                      className="sr-only"
                      disabled={!allowed}
                      checked={(isPremium ? duration : 'forever') === value}
                      onChange={() => setDuration(value)}
                    />
                    {allowed ? null : <Lock aria-hidden className="size-3.5" />}
                    {t(`durations.${value}`)}
                  </label>
                );
              })}
            </div>
            {isPremium ? null : <p className="text-muted text-xs">{t('timerPremium')}</p>}
          </fieldset>

          <p className="text-muted text-xs">{t('shareHint')}</p>
          {share.isError ? (
            <p role="alert" className="text-sm text-red-600">
              {tAlbums(`errors.${share.error.code}`)}
            </p>
          ) : null}
        </div>
      )}
    </BottomSheet>
  );
}
