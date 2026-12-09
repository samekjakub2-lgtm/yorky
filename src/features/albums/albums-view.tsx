'use client';

import { ChevronLeft, ChevronRight, Lock } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { type FormEvent, useState } from 'react';

import { Button } from '@/components/button';
import { PageHeader } from '@/components/page-header';
import { Switch } from '@/components/switch';
import { TextField } from '@/components/text-field';
import { useCreateAlbum, useMyAlbums, useSetShowAlbums } from '@/features/albums/api';
import { albumLimits, isAlbumUnlocked } from '@/features/albums/schemas';
import { usePremium } from '@/features/premium/use-premium';
import { useMyProfile } from '@/features/profile/api';

/** Profil → Súkromné albumy (/profile/albumy): zoznam a vytvorenie albumu. */
export function AlbumsView() {
  const t = useTranslations('albums');
  const tCommon = useTranslations('common');
  const router = useRouter();
  const albums = useMyAlbums();
  const premium = usePremium();
  const isPremium = premium.data === true;
  const limits = albumLimits(isPremium);
  const create = useCreateAlbum();
  const [title, setTitle] = useState('');
  const myProfile = useMyProfile();
  const setShow = useSetShowAlbums();
  // Optimisticky prepnutá hodnota, kým server nepotvrdí.
  const showAlbums = setShow.isPending ? setShow.variables : (myProfile.data?.show_albums ?? true);

  const list = albums.data ?? [];
  const canCreate = albums.isSuccess && list.length < limits.albums;

  const onCreate = (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim() || create.isPending) return;
    create.mutate(title, {
      onSuccess: (albumId) => {
        setTitle('');
        router.push(`/profile/albumy/${albumId}`);
      },
    });
  };

  return (
    <div className="mb-8 flex flex-col gap-6">
      <PageHeader title={t('title')}>
        <Link
          href="/profile"
          aria-label={t('backToProfile')}
          className="bg-surface flex size-11 shrink-0 items-center justify-center rounded-full">
          <ChevronLeft aria-hidden className="size-6" />
        </Link>
      </PageHeader>

      <p className="text-muted text-sm">{t('intro')}</p>

      {myProfile.data ? (
        <div className="bg-surface rounded-2xl px-4">
          <Switch
            label={t('showOnProfile')}
            description={t('showOnProfileHint')}
            checked={showAlbums}
            disabled={setShow.isPending}
            onChange={(value) => setShow.mutate(value)}
          />
          {setShow.isError ? (
            <p role="alert" className="pb-3 text-sm text-red-600">
              {t(`errors.${setShow.error.code}`)}
            </p>
          ) : null}
        </div>
      ) : null}

      {albums.isPending ? (
        <p className="text-muted">{tCommon('loading')}</p>
      ) : albums.isError ? (
        <p role="alert" className="text-sm text-red-600">
          {t('errors.generic')}
        </p>
      ) : list.length === 0 ? (
        <p className="text-muted">{t('empty')}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {list.map((album, index) => {
            const unlocked = isAlbumUnlocked(index, isPremium);
            return (
              <li key={album.id}>
                <Link
                  href={`/profile/albumy/${album.id}`}
                  className="bg-surface flex min-h-16 items-center gap-3 rounded-2xl px-4 py-3">
                  <Lock aria-hidden className="text-accent size-5 shrink-0" />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate font-semibold">{album.title}</span>
                    <span className="text-muted text-xs">
                      {unlocked ? t('photoCount', { count: album.photos.length }) : t('locked')}
                    </span>
                  </span>
                  <ChevronRight aria-hidden className="text-muted size-5 shrink-0" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      {canCreate ? (
        <form onSubmit={onCreate} className="flex flex-col gap-3">
          <TextField
            label={t('newTitleLabel')}
            placeholder={t('newTitlePlaceholder')}
            value={title}
            maxLength={40}
            onChange={(event) => setTitle(event.target.value)}
            error={create.error ? t(`errors.${create.error.code}`) : undefined}
          />
          <Button type="submit" loading={create.isPending} disabled={!title.trim()}>
            {t('create')}
          </Button>
        </form>
      ) : albums.isSuccess ? (
        <p className="text-muted text-sm">{t('limitReached')}</p>
      ) : null}

      <p className="text-muted text-xs">
        {t('limits', {
          albums: limits.albums,
          photos: limits.photos,
        })}{' '}
        {isPremium ? null : t('premiumHint')}
      </p>
      <p className="text-muted text-xs">{t('moderationHint')}</p>
    </div>
  );
}
