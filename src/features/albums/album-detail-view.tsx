'use client';

import { ChevronLeft, Lock } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useFormatter, useTranslations } from 'next-intl';
import { type ChangeEvent, type FormEvent, useRef, useState } from 'react';

import { Button } from '@/components/button';
import { PageHeader } from '@/components/page-header';
import { Photo } from '@/components/photo';
import { TextField } from '@/components/text-field';
import {
  type AlbumMutationError,
  type MyAlbum,
  useAlbumGrants,
  useAlbumPhotoUrls,
  useDeleteAlbum,
  useDeleteAlbumPhoto,
  useMyAlbums,
  useRenameAlbum,
  useRevokeAlbumAccess,
  useUploadAlbumPhoto,
} from '@/features/albums/api';
import { albumLimits, isAlbumPhotoUnlocked, isAlbumUnlocked } from '@/features/albums/schemas';
import { useUserId } from '@/features/auth/user-context';
import { CHAT_PHOTO_MAX_INPUT_BYTES } from '@/features/chat/photo-path';
import { usePremium } from '@/features/premium/use-premium';

type DetailError = AlbumMutationError['code'] | 'notImage' | 'tooLarge';

/** Detail albumu (/profile/albumy/[id]): fotky, názov, kto má prístup, zmazanie. */
export function AlbumDetailView({ albumId }: { albumId: string }) {
  const t = useTranslations('albums');
  const tCommon = useTranslations('common');
  const albums = useMyAlbums();
  const premium = usePremium();
  const isPremium = premium.data === true;
  const index = albums.data?.findIndex((a) => a.id === albumId) ?? -1;
  const album = index >= 0 ? albums.data?.[index] : undefined;

  const header = (
    <PageHeader title={album?.title ?? t('title')}>
      <Link
        href="/profile/albumy"
        aria-label={t('back')}
        className="bg-surface flex size-11 shrink-0 items-center justify-center rounded-full">
        <ChevronLeft aria-hidden className="size-6" />
      </Link>
    </PageHeader>
  );

  if (albums.isPending) {
    return (
      <>
        {header}
        <p className="text-muted">{tCommon('loading')}</p>
      </>
    );
  }
  if (!album) {
    return (
      <>
        {header}
        <p className="text-muted">{t('detail.notFound')}</p>
      </>
    );
  }

  return (
    <div className="mb-8 flex flex-col gap-8">
      {header}
      {!isAlbumUnlocked(index, isPremium) ? (
        <p className="bg-surface flex items-center gap-2 rounded-2xl px-4 py-3 text-sm">
          <Lock aria-hidden className="size-4 shrink-0" />
          {t('locked')}
        </p>
      ) : null}
      <AlbumPhotos album={album} isPremium={isPremium} />
      <AlbumAccess albumId={album.id} />
      <AlbumSettings album={album} />
    </div>
  );
}

function AlbumPhotos({ album, isPremium }: { album: MyAlbum; isPremium: boolean }) {
  const t = useTranslations('albums');
  const userId = useUserId();
  const inputRef = useRef<HTMLInputElement>(null);
  const urls = useAlbumPhotoUrls(album.photos.map((p) => p.storage_path));
  const upload = useUploadAlbumPhoto(userId, album.id);
  const remove = useDeleteAlbumPhoto();
  const [error, setError] = useState<DetailError | null>(null);
  const max = albumLimits(isPremium).photos;
  const canAdd = album.photos.length < max && !upload.isPending;

  const onFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) return setError('notImage');
    if (file.size > CHAT_PHOTO_MAX_INPUT_BYTES) return setError('tooLarge');
    setError(null);
    upload.mutate(file, { onError: (e) => setError(e.code) });
  };

  return (
    <section aria-labelledby="album-photos-title" className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between">
        <h2 id="album-photos-title" className="text-lg font-semibold">
          {t('detail.photosTitle')}
        </h2>
        <span className="text-muted text-sm">
          {t('detail.photosCount', { count: album.photos.length, max })}
        </span>
      </div>
      <ul className="grid grid-cols-3 gap-2">
        {album.photos.map((photo, i) => {
          const url = urls.data?.get(photo.storage_path);
          const unlocked = isAlbumPhotoUnlocked(i, isPremium);
          return (
            <li
              key={photo.id}
              className="bg-surface relative aspect-[3/4] overflow-hidden rounded-2xl">
              {url ? (
                <Photo
                  src={url}
                  alt={t('detail.alt', { index: i + 1 })}
                  className={unlocked ? '' : 'opacity-40 grayscale'}
                />
              ) : null}
              {unlocked ? null : (
                <span className="absolute bottom-1 left-1 flex items-center gap-1 rounded-full bg-black/60 px-2 py-0.5 text-xs text-white">
                  <Lock aria-hidden className="size-3" />
                  <span className="sr-only">{t('detail.lockedPhoto')}</span>
                </span>
              )}
              <button
                type="button"
                onClick={() => remove.mutate(photo.id, { onError: (e) => setError(e.code) })}
                disabled={remove.isPending}
                aria-label={t('detail.deletePhoto', { index: i + 1 })}
                className="absolute top-1 right-1 flex size-11 items-center justify-center rounded-full bg-black/50 text-lg text-white disabled:opacity-50">
                <span aria-hidden>×</span>
              </button>
            </li>
          );
        })}
        {canAdd || upload.isPending ? (
          <li>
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
                  <span aria-hidden className="text-2xl leading-none">
                    +
                  </span>
                  {t('detail.add')}
                </>
              )}
            </button>
          </li>
        ) : null}
      </ul>
      <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={onFile} />
      <p className="text-muted text-xs">{t('detail.privacyHint')}</p>
      {error ? (
        <p role="alert" className="text-sm text-red-600">
          {t(`errors.${error}`)}
        </p>
      ) : null}
    </section>
  );
}

function AlbumAccess({ albumId }: { albumId: string }) {
  const t = useTranslations('albums');
  const format = useFormatter();
  const grants = useAlbumGrants(albumId);
  const revoke = useRevokeAlbumAccess();
  const list = grants.data ?? [];

  return (
    <section aria-labelledby="album-access-title" className="flex flex-col gap-3">
      <h2 id="album-access-title" className="text-lg font-semibold">
        {t('detail.accessTitle')}
      </h2>
      {grants.isSuccess && list.length === 0 ? (
        <p className="text-muted text-sm">{t('detail.accessEmpty')}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-black/5 dark:divide-white/10">
          {list.map((grant) => (
            <li key={grant.user_id} className="flex min-h-14 items-center gap-3">
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-semibold">{grant.display_name}</span>
                <span className="text-muted text-xs">
                  {grant.expires_at
                    ? t('detail.expiresAt', {
                        time: format.dateTime(new Date(grant.expires_at), {
                          dateStyle: 'short',
                          timeStyle: 'short',
                        }),
                      })
                    : t('detail.forever')}
                </span>
              </span>
              <button
                type="button"
                onClick={() => revoke.mutate({ albumId, userId: grant.user_id })}
                disabled={revoke.isPending}
                aria-label={t('detail.revokeLabel', { name: grant.display_name })}
                className="bg-surface min-h-11 rounded-xl px-4 text-sm font-semibold disabled:opacity-50">
                {t('detail.revoke')}
              </button>
            </li>
          ))}
        </ul>
      )}
      {revoke.isError ? (
        <p role="alert" className="text-sm text-red-600">
          {t(`errors.${revoke.error.code}`)}
        </p>
      ) : null}
    </section>
  );
}

function AlbumSettings({ album }: { album: MyAlbum }) {
  const t = useTranslations('albums');
  const router = useRouter();
  const rename = useRenameAlbum(album.id);
  const remove = useDeleteAlbum();
  const [title, setTitle] = useState(album.title);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const onRename = (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim() || title.trim() === album.title) return;
    rename.mutate(title);
  };

  const onDelete = () =>
    remove.mutate(album.id, { onSuccess: () => router.replace('/profile/albumy') });

  return (
    <section className="flex flex-col gap-4">
      <form onSubmit={onRename} className="flex flex-col gap-3">
        <TextField
          label={t('newTitleLabel')}
          value={title}
          maxLength={40}
          onChange={(event) => setTitle(event.target.value)}
          error={rename.error ? t(`errors.${rename.error.code}`) : undefined}
        />
        <Button
          type="submit"
          variant="secondary"
          loading={rename.isPending}
          disabled={!title.trim() || title.trim() === album.title}>
          {t('detail.rename')}
        </Button>
      </form>

      {confirmDelete ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-red-600/30 p-4">
          <p className="text-sm">{t('detail.deleteConfirm')}</p>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setConfirmDelete(false)}>
              {t('detail.cancel')}
            </Button>
            <Button variant="danger" loading={remove.isPending} onClick={onDelete}>
              {t('detail.deleteConfirmButton')}
            </Button>
          </div>
          {remove.isError ? (
            <p role="alert" className="text-sm text-red-600">
              {t(`errors.${remove.error.code}`)}
            </p>
          ) : null}
        </div>
      ) : (
        <Button variant="danger" onClick={() => setConfirmDelete(true)}>
          {t('detail.delete')}
        </Button>
      )}
    </section>
  );
}
