'use client';

import { Eye, Lock, MessageCircle } from 'lucide-react';
import Link from 'next/link';
import { useFormatter, useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';

import { Photo } from '@/components/photo';
import { PhotoLightbox } from '@/components/photo-lightbox';
import {
  type ProfileAlbum,
  useAlbumPhotoUrls,
  useProfileAlbums,
  useRequestAlbumAccess,
} from '@/features/albums/api';
import { ReportAlbumButton } from '@/features/albums/report-album-button';

type OpenAlbum = Extract<ProfileAlbum, { kind: 'open' }>;

/**
 * Súkromné albumy v detaile profilu – pás dlaždíc hneď pod menom a údajmi.
 * Zamknutý album = dekoratívna plocha so zámkom a počtom fotiek (server nevráti nič viac);
 * odomknutý = rozmazaná miniatúra, názov a platnosť, ťuk otvorí fotky v lightboxe.
 * Podpísané URL (60 s) iba v pamäti, miniatúry iba pre odomknuté albumy.
 */
export function ProfileAlbums({
  userId,
  isMe = false,
  sectionId,
  headingLevel = 2,
  onOpenChat,
  chatPending = false,
}: {
  userId: string;
  /** Náhľad vlastného profilu: albumy tak, ako ich vidia ostatní, + odkaz na správu. */
  isMe?: boolean;
  /** Kotva pre štítok na fotkách. */
  sectionId?: string;
  headingLevel?: 2 | 3;
  onOpenChat?: () => void;
  chatPending?: boolean;
}) {
  const t = useTranslations('profileDetail.albums');
  const albums = useProfileAlbums(userId);
  const request = useRequestAlbumAccess(userId);
  const [viewing, setViewing] = useState<OpenAlbum | null>(null);

  const list = albums.data?.albums ?? [];
  const openAlbums = list.filter((album): album is OpenAlbum => album.kind === 'open');
  const thumbs = useAlbumPhotoUrls(
    openAlbums.flatMap((album) => album.photoPaths.slice(0, 1)),
    openAlbums.length > 0,
  );

  if (list.length === 0) return null;

  const hasLocked = list.some((album) => album.kind === 'locked');
  const requested = albums.data?.requested === true || request.isSuccess;
  const Heading = headingLevel === 2 ? 'h2' : 'h3';

  return (
    <section
      id={sectionId}
      aria-labelledby={sectionId ? `${sectionId}-title` : undefined}
      className="bg-surface flex scroll-mt-4 flex-col gap-3 rounded-3xl p-4">
      <div className="flex items-baseline justify-between gap-2">
        <Heading
          id={sectionId ? `${sectionId}-title` : undefined}
          className="flex items-center gap-1.5 text-sm font-bold">
          <Lock aria-hidden className="text-accent size-4" />
          {t('title', { count: list.length })}
        </Heading>
        {isMe ? (
          <Link
            href="/profile/albumy"
            className="text-accent -my-3 flex min-h-11 items-center text-sm font-semibold">
            {t('manage')}
          </Link>
        ) : null}
      </div>

      <ul className="no-scrollbar -mx-4 flex snap-x gap-2 overflow-x-auto px-4">
        {list.map((album) => (
          <li key={album.key} className="w-32 shrink-0 snap-start">
            {album.kind === 'open' ? (
              <OpenTile
                album={album}
                thumb={thumbs.data?.get(album.photoPaths[0] ?? '')}
                onOpen={() => setViewing(album)}
              />
            ) : (
              <LockedTile count={album.photoCount} />
            )}
          </li>
        ))}
      </ul>

      {isMe ? (
        <p className="text-muted text-xs">{t('previewHint')}</p>
      ) : hasLocked ? (
        requested ? (
          <div className="flex flex-col gap-2">
            <p role="status" className="text-muted text-sm">
              {t('requested')}
            </p>
            {onOpenChat ? (
              <button
                type="button"
                onClick={onOpenChat}
                disabled={chatPending}
                className="bg-background flex min-h-11 items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold disabled:opacity-50">
                <MessageCircle aria-hidden className="size-4" />
                {t('openChat')}
              </button>
            ) : null}
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <p className="text-muted text-sm">{t('lockedHint')}</p>
            <button
              type="button"
              onClick={() => request.mutate()}
              disabled={request.isPending}
              aria-busy={request.isPending}
              className="bg-brand text-on-brand flex min-h-11 items-center justify-center gap-2 rounded-full px-5 text-sm font-bold disabled:opacity-50">
              <Lock aria-hidden className="size-4" />
              {t('request')}
            </button>
            {request.isError ? (
              <p role="alert" className="text-sm text-red-600">
                {request.error.code === 'rate_limited' ? t('rateLimited') : t('failed')}
              </p>
            ) : null}
          </div>
        )
      ) : null}

      {!isMe && openAlbums.length > 0 ? (
        <ReportAlbumButton
          ownerId={userId}
          albums={openAlbums.map((album) => ({ id: album.albumId, title: album.title }))}
        />
      ) : null}

      {viewing ? <AlbumLightbox album={viewing} onClose={() => setViewing(null)} /> : null}
    </section>
  );
}

function LockedTile({ count }: { count: number }) {
  const t = useTranslations('profileDetail.albums');
  return (
    <div className="relative flex aspect-[3/4] flex-col justify-end overflow-hidden rounded-2xl p-2 text-white">
      {/* Čisto dekorácia – žiadna fotka z albumu sa ku klientovi nedostane. */}
      <div aria-hidden className="absolute inset-0 grid grid-cols-2 gap-1 bg-black/60 p-1">
        <span className="bg-brand rounded-xl blur-md" />
        <span className="rounded-xl bg-violet-500/70 blur-md" />
        <span className="bg-accent rounded-xl blur-md" />
        <span className="rounded-xl bg-fuchsia-500/60 blur-md" />
      </div>
      <span
        aria-hidden
        className="absolute inset-0 flex items-center justify-center bg-black/25 backdrop-blur-sm">
        <span className="flex size-10 items-center justify-center rounded-full bg-white/20">
          <Lock className="size-5" />
        </span>
      </span>
      <span className="relative text-xs leading-tight font-bold">{t('lockedTitle')}</span>
      <span className="relative text-[0.7rem] text-white/85">{t('photoCount', { count })}</span>
    </div>
  );
}

function OpenTile({
  album,
  thumb,
  onOpen,
}: {
  album: OpenAlbum;
  thumb: string | undefined;
  onOpen: () => void;
}) {
  const t = useTranslations('profileDetail.albums');
  const format = useFormatter();
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={t('openAlbum', { title: album.title, count: album.photoCount })}
      className="bg-background relative flex aspect-[3/4] w-full flex-col justify-end overflow-hidden rounded-2xl p-2 text-left text-white">
      {thumb ? (
        <span aria-hidden className="absolute inset-0 scale-110 blur-md">
          <Photo src={thumb} alt="" />
        </span>
      ) : null}
      <span aria-hidden className="absolute inset-0 bg-linear-to-t from-black/75 to-black/10" />
      <span
        aria-hidden
        className="absolute top-2 right-2 flex size-8 items-center justify-center rounded-full bg-black/40">
        <Eye className="size-4" />
      </span>
      <span className="relative truncate text-xs leading-tight font-bold">{album.title}</span>
      <span className="relative text-[0.7rem] leading-tight text-white/85">
        {album.expiresAt
          ? t('until', {
              count: album.photoCount,
              time: format.dateTime(new Date(album.expiresAt), {
                dateStyle: 'short',
                timeStyle: 'short',
              }),
            })
          : t('photoCount', { count: album.photoCount })}
      </span>
    </button>
  );
}

/** Fotky albumu na celú obrazovku – URL sa podpíšu až pri otvorení (60 s), iba v pamäti. */
function AlbumLightbox({ album, onClose }: { album: OpenAlbum; onClose: () => void }) {
  const t = useTranslations('profileDetail.albums');
  const urls = useAlbumPhotoUrls(album.photoPaths);
  const [index, setIndex] = useState(0);
  const total = album.photoPaths.length;
  const photos = useMemo(
    () =>
      album.photoPaths.map((path, i) => ({
        src: urls.data?.get(path),
        alt: t('photoAlt', { title: album.title, index: i + 1, total }),
      })),
    [album.photoPaths, album.title, urls.data, t, total],
  );
  return <PhotoLightbox photos={photos} index={index} onIndexChange={setIndex} onClose={onClose} />;
}

/** Štítok na fotkách profilu („2 súkromné albumy“) – ťuk posunie na sekciu albumov. */
export function AlbumsPhotoBadge({ userId, targetId }: { userId: string; targetId: string }) {
  const t = useTranslations('profileDetail.albums');
  const albums = useProfileAlbums(userId);
  const count = albums.data?.albums.length ?? 0;
  if (count === 0) return null;
  return (
    <button
      type="button"
      onClick={() =>
        document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }
      className="flex min-h-11 items-center">
      <span className="flex items-center gap-1.5 rounded-full bg-black/55 px-3 py-1.5 text-xs font-bold text-white backdrop-blur-sm">
        <Lock aria-hidden className="size-3.5" />
        {t('badge', { count })}
      </span>
    </button>
  );
}
