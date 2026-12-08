'use client';

import { ChevronLeft, ChevronRight, Maximize2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { type ReactNode, useMemo, useRef, useState } from 'react';

import { seededGradientClass } from '@/components/gradient-seed';
import { Photo } from '@/components/photo';
import { PhotoLightbox } from '@/components/photo-lightbox';
import { useSignedPhotoUrls } from '@/features/profile/api';

/**
 * Fotky profilu: listovanie prstom (scroll-snap), šípky pre myš, rad náhľadov pod fotkou
 * a plnoobrazovkové zväčšenie (klik na fotku alebo ikonu v rohu). Bez fotky farebný prechod
 * s iniciálou. `overlay` = prvky v ľavom hornom rohu (napr. odkaz späť), `badge` = ľavý dolný roh.
 */
export function PhotoGallery({
  userId,
  name,
  photoPaths,
  embedded = false,
  overlay,
  badge,
}: {
  userId: string;
  name: string;
  photoPaths: readonly string[];
  embedded?: boolean;
  overlay?: ReactNode;
  /** Prvok v ľavom dolnom rohu (štítok so súkromnými albumami). */
  badge?: ReactNode;
}) {
  const t = useTranslations('discovery');
  const tLightbox = useTranslations('lightbox');
  const urls = useSignedPhotoUrls(photoPaths);
  const listRef = useRef<HTMLUListElement>(null);
  const [index, setIndex] = useState(0);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const count = photoPaths.length;
  const alt = t('photoAlt', { name });
  const lightboxPhotos = useMemo(
    () => photoPaths.map((path) => ({ src: urls.data?.get(path), alt })),
    [photoPaths, urls.data, alt],
  );

  const scrollTo = (next: number) => {
    const el = listRef.current;
    if (el) el.scrollTo({ left: next * el.clientWidth, behavior: 'smooth' });
  };

  const openLightbox = (at: number) => setLightboxIndex(at);
  const closeLightbox = () => {
    // Po zatvorení ukáž v detaile fotku, na ktorej používateľ skončil.
    if (lightboxIndex !== null && lightboxIndex !== index) {
      const el = listRef.current;
      if (el) el.scrollTo({ left: lightboxIndex * el.clientWidth });
    }
    setLightboxIndex(null);
  };

  return (
    <div className="flex flex-col gap-2">
      <div
        className={
          embedded
            ? 'relative overflow-hidden rounded-3xl'
            : 'relative -mx-4 -mt-[env(safe-area-inset-top)] md:mx-0 md:mt-0 md:overflow-hidden md:rounded-3xl'
        }>
        {count > 0 ? (
          <ul
            ref={listRef}
            className="no-scrollbar flex aspect-[3/4] snap-x snap-mandatory overflow-x-auto"
            onScroll={(event) => {
              const el = event.currentTarget;
              setIndex(Math.round(el.scrollLeft / Math.max(el.clientWidth, 1)));
            }}>
            {photoPaths.map((path, i) => {
              const src = urls.data?.get(path);
              return (
                <li key={path} className="bg-surface h-full w-full shrink-0 snap-center">
                  <button
                    type="button"
                    onClick={() => openLightbox(i)}
                    aria-label={tLightbox('open', { current: i + 1, total: count })}
                    className="block size-full cursor-zoom-in">
                    {src ? <Photo src={src} alt={alt} /> : null}
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <div
            className={`${seededGradientClass(userId)} flex aspect-[3/4] items-center justify-center text-7xl font-extrabold text-white/90`}>
            <span aria-hidden>{name.trim().charAt(0).toUpperCase()}</span>
          </div>
        )}

        {count > 1 ? (
          <>
            <button
              type="button"
              aria-label={t('prevPhoto')}
              disabled={index === 0}
              onClick={() => scrollTo(index - 1)}
              className="absolute top-1/2 left-2 hidden size-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur transition-opacity disabled:opacity-0 pointer-fine:flex">
              <ChevronLeft aria-hidden className="size-6" />
            </button>
            <button
              type="button"
              aria-label={t('nextPhoto')}
              disabled={index >= count - 1}
              onClick={() => scrollTo(index + 1)}
              className="absolute top-1/2 right-2 hidden size-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur transition-opacity disabled:opacity-0 pointer-fine:flex">
              <ChevronRight aria-hidden className="size-6" />
            </button>
            <div
              aria-hidden
              className="absolute inset-x-0 top-[calc(env(safe-area-inset-top)+0.5rem)] flex justify-center gap-1 px-16 pt-1 md:top-2">
              {photoPaths.map((path, i) => (
                <span
                  key={path}
                  className={`h-1 flex-1 rounded-full ${i === index ? 'bg-white' : 'bg-white/40'}`}
                />
              ))}
            </div>
          </>
        ) : null}

        {count > 0 ? (
          <button
            type="button"
            onClick={() => openLightbox(index)}
            aria-label={tLightbox('open', { current: index + 1, total: count })}
            className="absolute right-3 bottom-3 flex size-11 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-sm">
            <Maximize2 aria-hidden className="size-5" />
          </button>
        ) : null}

        {badge ? <div className="absolute bottom-1 left-2">{badge}</div> : null}

        {overlay ? (
          <div className="absolute top-[calc(env(safe-area-inset-top)+0.5rem)] left-2 md:top-2">
            {overlay}
          </div>
        ) : null}
      </div>

      {count > 1 ? (
        <ul
          aria-label={tLightbox('thumbnails')}
          className="no-scrollbar flex gap-2 overflow-x-auto px-0.5 py-1">
          {photoPaths.map((path, i) => {
            const src = urls.data?.get(path);
            return (
              <li key={path} className="shrink-0">
                <button
                  type="button"
                  onClick={() => scrollTo(i)}
                  aria-label={tLightbox('show', { current: i + 1, total: count })}
                  aria-current={i === index ? 'true' : undefined}
                  className={`bg-surface block size-14 overflow-hidden rounded-xl ring-2 transition-[box-shadow,opacity] ${
                    i === index ? 'ring-accent' : 'opacity-70 ring-transparent'
                  }`}>
                  {src ? <Photo src={src} alt="" /> : null}
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}

      {lightboxIndex !== null ? (
        <PhotoLightbox
          photos={lightboxPhotos}
          index={lightboxIndex}
          onIndexChange={setLightboxIndex}
          onClose={closeLightbox}
        />
      ) : null}
    </div>
  );
}
