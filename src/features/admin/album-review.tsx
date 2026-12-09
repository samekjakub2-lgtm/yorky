'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { useId, useState, useTransition } from 'react';

import { Button } from '@/components/button';
import { Photo } from '@/components/photo';
import { type AdminAlbum, reviewUserAlbums } from '@/features/admin/actions';
import { DATE } from '@/features/admin/format';
import { ModerationAction } from '@/features/admin/moderation-action';
import type { StaffRole } from '@/features/admin/roles';
import { Badge, Card } from '@/features/admin/ui';

/**
 * Súkromné albumy používateľa v paneli. Obsah sa načíta až po zadaní dôvodu (audit v DB),
 * moderátor iba v rámci nahlásenia. Fotky sú rozmazané, kým ich admin neodkryje; podpísané
 * URL (60 s) žijú iba v pamäti tejto komponenty.
 */
export function AlbumReview({
  userId,
  reportId,
  role,
  albumCount,
  photoCount,
  reportedAlbum,
}: {
  userId: string;
  reportId?: string;
  role: StaffRole;
  albumCount: number;
  photoCount: number;
  reportedAlbum: boolean;
}) {
  const t = useTranslations('admin.albums');
  const tActions = useTranslations('admin.actions');
  const format = useFormatter();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState(() => (reportId ? t('reasonFromReport') : ''));
  const [albums, setAlbums] = useState<AdminAlbum[] | null>(null);
  const [revealed, setRevealed] = useState<ReadonlySet<string>>(new Set());
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const canReview = role === 'admin' || reportId !== undefined;

  const load = () => {
    setError(undefined);
    startTransition(async () => {
      const result = await reviewUserAlbums({ userId, reportId, reason });
      if (!result.ok) {
        setError(tActions(`errors.${result.error}`));
        return;
      }
      setAlbums(result.data);
      setRevealed(new Set());
      setOpen(false);
    });
  };

  const hide = () => {
    setAlbums(null);
    setRevealed(new Set());
  };

  const removePhoto = (albumId: string, photoId: string) =>
    setAlbums((current) =>
      current
        ? current.map((album) =>
            album.id === albumId
              ? { ...album, photos: album.photos.filter((photo) => photo.id !== photoId) }
              : album,
          )
        : current,
    );
  const removeAlbum = (albumId: string) =>
    setAlbums((current) => (current ? current.filter((album) => album.id !== albumId) : current));

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-bold">{t('title')}</h2>
        {reportedAlbum ? <Badge tone="danger">{t('reportedBadge')}</Badge> : null}
      </div>
      <p className="text-muted text-sm">
        {albumCount === 0 ? t('none') : t('summary', { albums: albumCount, photos: photoCount })}
      </p>

      {albumCount === 0 ? null : !canReview ? (
        <p className="text-muted text-sm">{t('moderatorOnlyReport')}</p>
      ) : albums ? (
        <>
          <p className="text-muted text-sm">{t('loadedHint')}</p>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" onClick={load} loading={pending}>
              {t('reload')}
            </Button>
            <Button variant="secondary" onClick={hide} disabled={pending}>
              {t('hide')}
            </Button>
          </div>
          {error ? (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          ) : null}
          {albums.length === 0 ? <p className="text-muted">{t('none')}</p> : null}
          <ul className="flex flex-col gap-4">
            {albums.map((album) => (
              <li key={album.id} className="bg-background flex flex-col gap-3 rounded-2xl p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-bold break-words">{album.title}</h3>
                  {album.isReported ? <Badge tone="danger">{t('reportedBadge')}</Badge> : null}
                </div>
                <p className="text-muted text-sm">
                  {t('albumMeta', {
                    date: format.dateTime(new Date(album.createdAt), DATE),
                    photos: album.photos.length,
                    grants: album.grantCount,
                  })}
                </p>
                {album.photos.length === 0 ? (
                  <p className="text-muted text-sm">{t('emptyAlbum')}</p>
                ) : (
                  <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {album.photos.map((photo) => (
                      <li key={photo.id} className="flex flex-col gap-2">
                        <div className="bg-surface relative aspect-[3/4] overflow-hidden rounded-xl">
                          {photo.url ? (
                            <>
                              <Photo
                                src={photo.url}
                                alt={t('photoAlt', {
                                  title: album.title,
                                  position: photo.position + 1,
                                })}
                                className={revealed.has(photo.id) ? '' : 'scale-110 blur-2xl'}
                              />
                              {revealed.has(photo.id) ? null : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setRevealed((current) => new Set(current).add(photo.id))
                                  }
                                  className="absolute inset-0 flex min-h-11 items-center justify-center bg-black/30 text-sm font-semibold text-white">
                                  {t('reveal')}
                                </button>
                              )}
                            </>
                          ) : (
                            <p className="text-muted p-2 text-xs">{t('photoExpired')}</p>
                          )}
                        </div>
                        <ModerationAction
                          kind="deleteAlbumPhoto"
                          target={{ photoId: photo.id, reportId }}
                          onDone={() => removePhoto(album.id, photo.id)}
                          compact
                        />
                      </li>
                    ))}
                  </ul>
                )}
                <ModerationAction
                  kind="deleteAlbum"
                  target={{ albumId: album.id, reportId }}
                  onDone={() => removeAlbum(album.id)}
                />
              </li>
            ))}
          </ul>
        </>
      ) : open ? (
        <div className="bg-background flex flex-col gap-2 rounded-2xl p-3">
          <p className="text-muted text-sm">{t('reasonHint')}</p>
          <label htmlFor={id} className="text-muted text-sm font-medium">
            {tActions('reasonLabel')}
          </label>
          <textarea
            id={id}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            minLength={3}
            maxLength={500}
            rows={2}
            placeholder={t('reasonPlaceholder')}
            className="bg-surface rounded-2xl px-4 py-3 text-base outline-none focus:ring-2 focus:ring-[var(--accent)]"
          />
          {error ? (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          ) : null}
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" onClick={() => setOpen(false)} disabled={pending}>
              {tActions('cancel')}
            </Button>
            <Button loading={pending} disabled={reason.trim().length < 3} onClick={load}>
              {t('show')}
            </Button>
          </div>
        </div>
      ) : (
        <>
          <Button variant="secondary" onClick={() => setOpen(true)}>
            {t('open')}
          </Button>
          {error ? (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          ) : null}
        </>
      )}
    </Card>
  );
}
