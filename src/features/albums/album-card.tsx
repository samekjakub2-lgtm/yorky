'use client';

import { ChevronLeft, ChevronRight, Lock, X } from 'lucide-react';
import { useFormatter, useNow, useTranslations } from 'next-intl';
import { type PointerEvent, useEffect, useRef, useState } from 'react';

import { Photo } from '@/components/photo';
import { useAlbumPhotoUrls, useRevokeAlbumAccess, useSharedAlbum } from '@/features/albums/api';
import { ReportAlbumButton } from '@/features/albums/report-album-button';
import { albumCardStatusFromMessage } from '@/features/albums/schemas';
import type { ChatMessage } from '@/features/chat/messages-cache';
import { type Point, swipeResult } from '@/lib/gestures/zoom-math';

/**
 * Karta súkromného albumu v chate. Odosielateľ vidí stav prístupu a môže ho jedným ťukom
 * odobrať; príjemca album otvorí. Po odobratí (Realtime UPDATE správy) alebo vypršaní sa
 * karta u oboch zmení na „Prístup bol odobratý“. Server prístup vynucuje sám (Storage RLS).
 */
export function AlbumCard({
  message,
  mine,
  partnerId,
}: {
  message: ChatMessage;
  mine: boolean;
  partnerId: string | null;
}) {
  const t = useTranslations('chat.album');
  const format = useFormatter();
  // Prekreslenie raz za minútu stačí – vypršanie overuje aj server pri každom podpise URL.
  const now = useNow({ updateInterval: 60_000 });
  const localStatus = albumCardStatusFromMessage(message, now.getTime());
  const version = `${message.album_id ?? ''}:${message.album_revoked_at ?? ''}`;
  const shared = useSharedAlbum(message.id, version);
  const revoke = useRevokeAlbumAccess();
  const [viewerOpen, setViewerOpen] = useState(false);

  const status = localStatus === 'active' ? (shared.data?.status ?? 'active') : localStatus;
  const active = status === 'active';

  const onRevoke = () => {
    if (!message.album_id || !partnerId) return;
    revoke.mutate({ albumId: message.album_id, userId: partnerId });
  };

  return (
    <div
      className={`flex w-64 flex-col gap-2 rounded-2xl p-3 ${
        mine ? 'bg-brand text-on-brand' : 'bg-surface'
      }`}>
      <div className="flex items-center gap-3">
        <span
          className={`flex size-11 shrink-0 items-center justify-center rounded-full ${
            mine ? 'bg-white/20' : 'bg-black/5 dark:bg-white/10'
          }`}>
          <Lock aria-hidden className="size-5" />
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="truncate font-semibold">
            {active && shared.data?.title ? shared.data.title : t('cardTitle')}
          </span>
          <span className={`text-xs ${mine ? 'text-white/80' : 'text-muted'}`}>
            {!active
              ? t('revoked')
              : shared.data
                ? message.album_expires_at
                  ? t('activeUntil', {
                      count: shared.data.photoCount,
                      time: format.dateTime(new Date(message.album_expires_at), {
                        dateStyle: 'short',
                        timeStyle: 'short',
                      }),
                    })
                  : t('active', { count: shared.data.photoCount })
                : null}
          </span>
        </span>
      </div>

      {active && shared.data && shared.data.photoPaths.length > 0 ? (
        <button
          type="button"
          onClick={() => setViewerOpen(true)}
          className={`min-h-11 rounded-xl px-4 text-sm font-semibold ${
            mine ? 'bg-white/20' : 'bg-brand text-on-brand'
          }`}>
          {t('open')}
        </button>
      ) : null}
      {mine && active && message.album_id && partnerId ? (
        <button
          type="button"
          onClick={onRevoke}
          disabled={revoke.isPending}
          aria-busy={revoke.isPending}
          className="min-h-11 rounded-xl bg-black/20 px-4 text-sm font-semibold disabled:opacity-50">
          {t('revoke')}
        </button>
      ) : null}
      {revoke.isError || shared.isError ? (
        <p role="alert" className="text-xs">
          {t('errors.failed')}
        </p>
      ) : null}

      {viewerOpen && active && shared.data ? (
        <AlbumViewer
          title={shared.data.title ?? t('cardTitle')}
          paths={shared.data.photoPaths}
          revealed={mine}
          onClose={() => setViewerOpen(false)}
          report={
            !mine && partnerId && message.album_id
              ? {
                  ownerId: partnerId,
                  album: { id: message.album_id, title: shared.data.title ?? t('cardTitle') },
                }
              : undefined
          }
        />
      ) : null}
    </div>
  );
}

/** Pohyb do tejto vzdialenosti (px) je ešte ťuk, nie ťah. */
const TAP_SLOP = 10;

/**
 * Prehliadač albumu na celú obrazovku. URL sa podpisujú až pri otvorení (60 s) a držia
 * sa iba v pamäti. Prijaté fotky sú rozmazané, kým ich používateľ neodkryje.
 * Listovanie: potiahnutie prstom doľava/doprava (aj myšou), šípky, klávesnica;
 * potiahnutie nadol zatvorí.
 */
function AlbumViewer({
  title,
  paths,
  revealed: initiallyRevealed,
  onClose,
  report,
}: {
  title: string;
  paths: string[];
  revealed: boolean;
  onClose: () => void;
  /** Prijatý album sa dá nahlásiť (vlastník = druhá strana chatu). */
  report?: { ownerId: string; album: { id: string; title: string } };
}) {
  const t = useTranslations('chat.album');
  const urls = useAlbumPhotoUrls(paths);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(initiallyRevealed);
  const closeRef = useRef<HTMLButtonElement>(null);
  const path = paths[index];
  const url = path ? urls.data?.get(path) : undefined;
  const swipe = useRef<{ start: Point; at: number; id: number } | null>(null);
  // Ťah nesmie zároveň „ťuknúť“ na Zobraziť fotku.
  const dragged = useRef(false);

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (!event.isPrimary) return;
    swipe.current = {
      start: { x: event.clientX, y: event.clientY },
      at: event.timeStamp,
      id: event.pointerId,
    };
    dragged.current = false;
  };
  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    const start = swipe.current;
    swipe.current = null;
    if (!start || start.id !== event.pointerId) return;
    const delta = { x: event.clientX - start.start.x, y: event.clientY - start.start.y };
    if (Math.hypot(delta.x, delta.y) > TAP_SLOP) dragged.current = true;
    const result = swipeResult(
      delta,
      event.timeStamp - start.at,
      event.currentTarget.clientWidth,
      index,
      paths.length,
    );
    if (result === 'next') setIndex((i) => Math.min(i + 1, paths.length - 1));
    else if (result === 'prev') setIndex((i) => Math.max(i - 1, 0));
    else if (result === 'close') onClose();
  };

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      if (event.key === 'ArrowRight') setIndex((i) => Math.min(i + 1, paths.length - 1));
      if (event.key === 'ArrowLeft') setIndex((i) => Math.max(i - 1, 0));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, paths.length]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex flex-col bg-black px-4 pt-[calc(env(safe-area-inset-top)+0.5rem)] pb-[calc(env(safe-area-inset-bottom)+1rem)] text-white">
      <header className="flex items-center justify-between gap-2">
        <span className="min-w-0 truncate font-semibold">{title}</span>
        <span className="text-sm text-white/70">
          {t('position', { index: index + 1, count: paths.length })}
        </span>
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          aria-label={t('close')}
          className="-mr-2 flex size-11 items-center justify-center rounded-full">
          <X aria-hidden className="size-6" />
        </button>
      </header>

      <div
        className="relative flex min-h-0 flex-1 touch-none items-center justify-center py-4 select-none"
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          swipe.current = null;
        }}>
        {url ? (
          <div className="relative max-h-full overflow-hidden rounded-2xl">
            <Photo
              src={url}
              alt={t('photoAlt', { index: index + 1, count: paths.length })}
              className={`max-h-[75dvh] !w-auto object-contain ${revealed ? '' : 'scale-110 blur-2xl'}`}
            />
            {revealed ? null : (
              <button
                type="button"
                onClick={() => {
                  if (!dragged.current) setRevealed(true);
                }}
                className="absolute inset-0 flex items-center justify-center bg-black/20 text-sm font-semibold">
                {t('reveal')}
              </button>
            )}
          </div>
        ) : urls.isError ? (
          <p className="text-sm text-white/70">{t('errors.failed')}</p>
        ) : (
          <span className="size-6 animate-spin rounded-full border-2 border-current border-t-transparent opacity-60" />
        )}
      </div>

      {report ? (
        <div className="pb-2">
          <ReportAlbumButton ownerId={report.ownerId} albums={[report.album]} tone="dark" />
        </div>
      ) : null}

      <div className="flex justify-between gap-2">
        <button
          type="button"
          onClick={() => setIndex((i) => Math.max(i - 1, 0))}
          disabled={index === 0}
          aria-label={t('previous')}
          className="flex size-12 items-center justify-center rounded-full bg-white/15 disabled:opacity-30">
          <ChevronLeft aria-hidden className="size-6" />
        </button>
        <button
          type="button"
          onClick={() => setIndex((i) => Math.min(i + 1, paths.length - 1))}
          disabled={index >= paths.length - 1}
          aria-label={t('next')}
          className="flex size-12 items-center justify-center rounded-full bg-white/15 disabled:opacity-30">
          <ChevronRight aria-hidden className="size-6" />
        </button>
      </div>
    </div>
  );
}
