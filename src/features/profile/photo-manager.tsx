'use client';

import { ArrowLeft, ArrowRight, Expand, Plus, Star, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { type ChangeEvent, type ReactNode, useRef, useState } from 'react';

import { BottomSheet } from '@/components/bottom-sheet';
import { Button } from '@/components/button';
import { Photo } from '@/components/photo';
import { PhotoLightbox } from '@/components/photo-lightbox';
import { useUserId } from '@/features/auth/user-context';
import {
  useDeletePhoto,
  useMyPhotos,
  useReorderPhotos,
  useSignedPhotoUrls,
  useUploadPhoto,
} from '@/features/profile/api';
import { moveBy, moveToFront } from '@/features/profile/photo-order';
import { MAX_PHOTOS } from '@/features/profile/schemas';

/** Max. veľkosť vybraného súboru pred prekódovaním (výsledok má max. 1600 px a pár stoviek kB). */
const MAX_INPUT_BYTES = 25 * 1024 * 1024;

type PhotoError = 'tooLarge' | 'notImage' | 'failed' | 'tooMany';

function SheetAction({
  icon,
  onClick,
  disabled,
  danger,
  children,
}: {
  icon: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
  children: ReactNode;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        className={`flex min-h-12 w-full items-center gap-3 rounded-2xl px-3 text-left text-sm font-semibold active:opacity-70 disabled:opacity-40 ${
          danger ? 'text-red-600' : 'text-foreground'
        }`}>
        <span aria-hidden className="flex size-5 shrink-0 items-center justify-center">
          {icon}
        </span>
        {children}
      </button>
    </li>
  );
}

/**
 * Profilové fotky ako album: mriežka, prvá fotka je profilová (väčšia dlaždica). Ťuknutie na
 * fotku otvorí spodný panel – nastaviť ako profilovú, posunúť, zobraziť, zmazať (s potvrdením).
 * Poradie mení RPC `reorder_my_photos`; nové fotky idú na koniec albumu.
 */
export function PhotoManager() {
  const t = useTranslations('profile.photos');
  const tCommon = useTranslations('common');
  const userId = useUserId();
  const inputRef = useRef<HTMLInputElement>(null);
  const photos = useMyPhotos();
  const list = photos.data ?? [];
  const ids = list.map((p) => p.id);
  const urls = useSignedPhotoUrls(list.map((p) => p.storage_path));
  const upload = useUploadPhoto(userId);
  const remove = useDeletePhoto();
  const reorder = useReorderPhotos();
  const [error, setError] = useState<PhotoError | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const selectedIndex = selectedId ? ids.indexOf(selectedId) : -1;
  const selected = selectedIndex >= 0 ? list[selectedIndex] : undefined;
  const selectedUrl = selected ? urls.data?.get(selected.storage_path) : undefined;
  const free = MAX_PHOTOS - list.length;

  const closeSheet = () => {
    setSelectedId(null);
    setConfirmDelete(false);
  };

  const onFiles = (event: ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(event.target.files ?? []);
    event.target.value = ''; // rovnaký súbor sa dá vybrať znova
    if (picked.length === 0) return;
    if (picked.some((f) => !f.type.startsWith('image/'))) return setError('notImage');
    if (picked.some((f) => f.size > MAX_INPUT_BYTES)) return setError('tooLarge');
    const files = picked.slice(0, Math.max(free, 0));
    setError(picked.length > files.length ? 'tooMany' : null);
    if (files.length === 0) return;
    upload.mutate(files, { onError: () => setError('failed') });
  };

  const applyOrder = (next: string[]) => {
    setError(null);
    reorder.mutate(next, { onError: () => setError('failed') });
  };

  const onMakeMain = () => {
    if (!selectedId) return;
    applyOrder(moveToFront(ids, selectedId));
    closeSheet();
  };

  const onDelete = () => {
    if (!selectedId) return;
    remove.mutate(selectedId, {
      onSuccess: closeSheet,
      onError: () => setError('failed'),
    });
  };

  const canAdd = photos.isSuccess && free > 0 && !upload.isPending;
  const lightboxPhotos = list.map((p, index) => ({
    src: urls.data?.get(p.storage_path),
    alt: t('alt', { index: index + 1 }),
  }));

  return (
    <section aria-labelledby="photos-title" className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between">
        <h2 id="photos-title" className="text-lg font-semibold">
          {t('title')}
        </h2>
        <span className="text-muted text-sm">
          {t('count', { count: list.length, max: MAX_PHOTOS })}
        </span>
      </div>
      <ul className="grid grid-cols-3 gap-2" data-testid="photo-album">
        {list.map((photo, index) => {
          const url = urls.data?.get(photo.storage_path);
          const isMain = index === 0;
          return (
            <li
              key={photo.id}
              className={`bg-surface relative aspect-[3/4] overflow-hidden rounded-2xl ${
                isMain ? 'col-span-2 row-span-2' : ''
              }`}>
              <button
                type="button"
                onClick={() => {
                  setConfirmDelete(false);
                  setSelectedId(photo.id);
                }}
                aria-label={isMain ? t('openMain') : t('open', { index: index + 1 })}
                className="block size-full outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-inset">
                {url ? <Photo src={url} alt="" /> : null}
              </button>
              {isMain ? (
                <span className="bg-brand text-on-brand pointer-events-none absolute bottom-2 left-2 flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold">
                  <Star aria-hidden className="size-3.5 fill-current" />
                  {t('primary')}
                </span>
              ) : null}
            </li>
          );
        })}
        {canAdd || upload.isPending ? (
          <li className={list.length === 0 ? 'col-span-2 row-span-2' : ''}>
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              disabled={!canAdd}
              aria-busy={upload.isPending}
              className="bg-surface text-muted flex aspect-[3/4] w-full flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-current/30 text-sm disabled:opacity-50">
              {upload.isPending ? (
                <span className="size-6 animate-spin rounded-full border-2 border-current border-t-transparent" />
              ) : (
                <>
                  <Plus aria-hidden className="size-6" />
                  {list.length === 0 ? t('addFirst') : t('add')}
                </>
              )}
            </button>
          </li>
        ) : null}
      </ul>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={onFiles}
      />
      <p className="text-muted text-xs">
        {list.length > 1 ? `${t('pickHint')} ` : ''}
        {t('privacyHint')}
      </p>
      {error ? (
        <p role="alert" className="text-sm text-red-600">
          {t(`errors.${error}`, { max: MAX_PHOTOS })}
        </p>
      ) : null}

      <BottomSheet
        open={selected !== undefined}
        title={
          selectedIndex === 0 ? t('sheetTitleMain') : t('sheetTitle', { index: selectedIndex + 1 })
        }
        closeLabel={tCommon('close')}
        onClose={closeSheet}>
        <div className="flex flex-col gap-3 pb-[env(safe-area-inset-bottom)]">
          <div className="bg-surface mx-auto aspect-[3/4] w-32 overflow-hidden rounded-2xl">
            {selectedUrl ? <Photo src={selectedUrl} alt="" /> : null}
          </div>
          {confirmDelete ? (
            <div className="flex flex-col gap-2">
              <p className="text-center text-sm">
                {selectedIndex === 0 && list.length > 1
                  ? t('confirmDeleteMain')
                  : t('confirmDelete')}
              </p>
              <Button variant="danger" onClick={onDelete} loading={remove.isPending}>
                {t('deleteConfirm')}
              </Button>
              <Button variant="secondary" onClick={() => setConfirmDelete(false)}>
                {tCommon('cancel')}
              </Button>
            </div>
          ) : (
            <>
              {selectedIndex === 0 ? (
                <p className="text-muted text-center text-sm">{t('isMain')}</p>
              ) : (
                <Button onClick={onMakeMain}>
                  <Star aria-hidden className="mr-2 size-4" />
                  {t('makeMain')}
                </Button>
              )}
              <ul className="flex flex-col">
                {list.length > 1 ? (
                  <>
                    <SheetAction
                      icon={<ArrowLeft className="size-5" />}
                      disabled={selectedIndex <= 0}
                      onClick={() => selectedId && applyOrder(moveBy(ids, selectedId, -1))}>
                      {t('moveEarlier')}
                    </SheetAction>
                    <SheetAction
                      icon={<ArrowRight className="size-5" />}
                      disabled={selectedIndex >= list.length - 1}
                      onClick={() => selectedId && applyOrder(moveBy(ids, selectedId, 1))}>
                      {t('moveLater')}
                    </SheetAction>
                  </>
                ) : null}
                <SheetAction
                  icon={<Expand className="size-5" />}
                  onClick={() => {
                    const index = selectedIndex;
                    closeSheet();
                    setLightboxIndex(index);
                  }}>
                  {t('view')}
                </SheetAction>
                <SheetAction
                  icon={<Trash2 className="size-5" />}
                  danger
                  onClick={() => setConfirmDelete(true)}>
                  {t('deleteAction')}
                </SheetAction>
              </ul>
            </>
          )}
        </div>
      </BottomSheet>

      {lightboxIndex !== null ? (
        <PhotoLightbox
          photos={lightboxPhotos}
          index={lightboxIndex}
          onIndexChange={setLightboxIndex}
          onClose={() => setLightboxIndex(null)}
        />
      ) : null}
    </section>
  );
}
