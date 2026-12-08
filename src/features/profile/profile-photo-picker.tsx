'use client';

import { Check } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { BottomSheet } from '@/components/bottom-sheet';
import { Photo } from '@/components/photo';
import { useMyPhotos, useReorderPhotos, useSignedPhotoUrls } from '@/features/profile/api';
import { moveToFront } from '@/features/profile/photo-order';

/**
 * Rýchly výber profilovej fotky z hlavičky Profilu: vodorovný pás mojich fotiek,
 * jedno ťuknutie = profilová (presun na začiatok albumu cez `reorder_my_photos`).
 */
export function ProfilePhotoPicker({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useTranslations('profile.photos');
  const tCommon = useTranslations('common');
  const photos = useMyPhotos();
  const list = photos.data ?? [];
  const urls = useSignedPhotoUrls(open ? list.map((p) => p.storage_path) : []);
  const reorder = useReorderPhotos();
  const [failed, setFailed] = useState(false);

  const pick = (id: string, index: number) => {
    if (index === 0) return onClose();
    setFailed(false);
    reorder.mutate(
      moveToFront(
        list.map((p) => p.id),
        id,
      ),
      { onSuccess: onClose, onError: () => setFailed(true) },
    );
  };

  return (
    <BottomSheet
      open={open}
      title={t('pickerTitle')}
      closeLabel={tCommon('close')}
      onClose={onClose}>
      <div className="flex flex-col gap-3 pb-[env(safe-area-inset-bottom)]">
        <p className="text-muted text-sm">{t('pickerHint')}</p>
        <ul className="no-scrollbar -mx-4 flex snap-x gap-2 overflow-x-auto px-4">
          {list.map((photo, index) => {
            const url = urls.data?.get(photo.storage_path);
            const isMain = index === 0;
            return (
              <li key={photo.id} className="shrink-0 snap-start">
                <button
                  type="button"
                  onClick={() => pick(photo.id, index)}
                  disabled={reorder.isPending}
                  aria-pressed={isMain}
                  aria-label={isMain ? t('openMain') : t('pickPhoto', { index: index + 1 })}
                  className={`bg-surface relative block aspect-[3/4] w-28 overflow-hidden rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] disabled:opacity-60 ${
                    isMain ? 'ring-2 ring-[var(--accent)] ring-inset' : ''
                  }`}>
                  {url ? <Photo src={url} alt="" /> : null}
                  {isMain ? (
                    <span
                      aria-hidden
                      className="bg-brand text-on-brand absolute top-1.5 right-1.5 flex size-6 items-center justify-center rounded-full">
                      <Check className="size-4" />
                    </span>
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
        {failed ? (
          <p role="alert" className="text-sm text-red-600">
            {t('errors.failed')}
          </p>
        ) : null}
      </div>
    </BottomSheet>
  );
}
