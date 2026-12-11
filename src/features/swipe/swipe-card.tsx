'use client';

import { ChevronUp, MapPin, MessageCircleMore } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { type Ref, useImperativeHandle, useState } from 'react';

import { AlbumBadge } from '@/components/album-badge';
import { OnlineDot, Tag } from '@/components/chip';
import { seededGradientClass } from '@/components/gradient-seed';
import { Photo } from '@/components/photo';
import { VerifiedBadge } from '@/components/verified-badge';
import { formatDistanceBucket } from '@/features/discovery/distance';
import { useAttributeLabels } from '@/features/profile/attribute-labels';
import { useStatusLabel } from '@/features/status/status-label';
import { photoStep, type SwipeDirection } from '@/features/swipe/gesture';
import type { SwipeCard as SwipeCardData } from '@/features/swipe/types';
import { useSwipeGesture } from '@/features/swipe/use-swipe-gesture';

export type SwipeCardHandle = { swipe: (direction: SwipeDirection) => void };

type SwipeCardProps = {
  card: SwipeCardData;
  photoUrls: ReadonlyMap<string, string>;
  /** Vrchná karta sa dá ťahať; karta pod ňou je iba náhľad. */
  isTop: boolean;
  /** Má súkromný album viditeľný na profile (iba áno/nie zo servera). */
  hasAlbum?: boolean;
  /** Bez povolenej polohy sa riadok so vzdialenosťou nezobrazí (server ju ani nevracia). */
  showDistance?: boolean;
  onSwiped: (direction: SwipeDirection) => void;
  onOpenDetail: () => void;
  ref?: Ref<SwipeCardHandle>;
};

/**
 * Karta profilu na celú plochu: fotka, spodný gradient, meno, vek, odznak, online bodka,
 * pásmo vzdialenosti, rola/orientácia, status a náhľad popisu. Nikdy poloha.
 */
export function SwipeCard({
  card,
  photoUrls,
  isTop,
  hasAlbum = false,
  showDistance = true,
  onSwiped,
  onOpenDetail,
  ref,
}: SwipeCardProps) {
  const t = useTranslations('swipe');
  const tDiscovery = useTranslations('discovery');
  const tCommon = useTranslations('common');
  const labels = useAttributeLabels();
  const statusLabel = useStatusLabel();
  const [photoIndex, setPhotoIndex] = useState(0);
  const photos = card.photo_paths;
  const current = photos[Math.min(photoIndex, Math.max(photos.length - 1, 0))];
  const src = current ? photoUrls.get(current) : undefined;

  const { cardRef, likeLabelRef, passLabelRef, flyOut, handlers } = useSwipeGesture({
    disabled: !isTop,
    onSwiped,
    onTap: (x, width, target) => {
      if (target instanceof Element && target.closest('[data-card-info]')) return;
      if (photos.length < 2) return;
      const step = photoStep(x, width);
      setPhotoIndex((i) => Math.max(0, Math.min(photos.length - 1, i + step)));
    },
  });
  useImperativeHandle(ref, () => ({ swipe: (direction) => flyOut(direction) }), [flyOut]);

  const role = labels.role(card.role);
  const orientation = labels.orientation(card.orientation);
  const status = statusLabel(card.status_preset, card.status_text);
  const tags = [...(role ? [role] : []), ...(orientation ? [orientation] : [])];

  return (
    <div
      ref={cardRef}
      {...handlers}
      aria-hidden={!isTop}
      className={`absolute inset-0 touch-none overflow-hidden rounded-3xl bg-[#160f30] shadow-[0_18px_40px_-18px_rgba(0,0,0,0.8)] will-change-transform select-none ${
        isTop ? 'cursor-grab active:cursor-grabbing' : 'pointer-events-none scale-[0.96] opacity-90'
      } transition-[scale,opacity] duration-300`}>
      {src ? (
        <Photo
          src={src}
          alt={tDiscovery('photoAlt', { name: card.display_name })}
          className="pointer-events-none"
        />
      ) : current ? (
        <div className="size-full animate-pulse bg-white/5" />
      ) : (
        <div
          className={`${seededGradientClass(card.id)} flex size-full items-center justify-center text-8xl font-extrabold text-white/90`}>
          <span aria-hidden>{card.display_name.trim().charAt(0).toUpperCase()}</span>
        </div>
      )}

      {photos.length > 1 ? (
        <div aria-hidden className="absolute inset-x-0 top-0 flex gap-1 px-3 pt-3">
          {photos.map((path, index) => (
            <span
              key={path}
              className={`h-1 flex-1 rounded-full ${index === photoIndex ? 'bg-white' : 'bg-white/35'}`}
            />
          ))}
        </div>
      ) : null}
      {photos.length > 1 ? (
        <span className="sr-only">
          {t('photoPosition', { current: photoIndex + 1, total: photos.length })}
        </span>
      ) : null}

      <div
        ref={likeLabelRef}
        aria-hidden
        className="absolute top-10 left-5 -rotate-12 rounded-xl border-4 border-emerald-400 px-3 py-1 text-2xl font-extrabold tracking-wider text-emerald-400 uppercase opacity-0">
        {t('stampLike')}
      </div>
      <div
        ref={passLabelRef}
        aria-hidden
        className="absolute top-10 right-5 rotate-12 rounded-xl border-4 border-rose-500 px-3 py-1 text-2xl font-extrabold tracking-wider text-rose-500 uppercase opacity-0">
        {t('stampPass')}
      </div>

      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-t from-black/90 via-black/45 to-transparent" />

      <button
        type="button"
        data-card-info
        tabIndex={isTop ? 0 : -1}
        onClick={onOpenDetail}
        aria-label={t('openDetail', { name: card.display_name })}
        className="absolute inset-x-0 bottom-0 flex flex-col items-start gap-1.5 px-5 pt-10 pb-5 text-left text-white outline-none focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:ring-inset">
        <span className="flex w-full items-center gap-2">
          <span className="truncate text-[1.75rem] leading-tight font-extrabold tracking-tight">
            {tCommon('nameAge', { name: card.display_name, age: card.age })}
          </span>
          {card.is_verified ? <VerifiedBadge label={tDiscovery('verified')} /> : null}
          {hasAlbum ? <AlbumBadge label={tDiscovery('tile.hasAlbum')} size="md" /> : null}
          {card.is_online ? <OnlineDot label={labels.online} /> : null}
          <ChevronUp aria-hidden className="ml-auto size-7 shrink-0 rounded-full bg-white/15 p-1" />
        </span>
        {showDistance ? (
          <span className="flex items-center gap-1 text-sm text-white/85">
            <MapPin aria-hidden className="size-4" />
            {formatDistanceBucket(tDiscovery, card.distance_bucket_km)}
          </span>
        ) : null}
        {tags.length > 0 ? (
          <span className="flex flex-wrap gap-1.5">
            {tags.map((tag) => (
              <Tag key={tag} tone="onPhoto">
                {tag}
              </Tag>
            ))}
          </span>
        ) : null}
        {status ? (
          <span className="bg-accent/90 text-on-accent flex max-w-full items-start gap-1.5 rounded-2xl px-3 py-1.5 text-sm font-semibold">
            <MessageCircleMore aria-hidden className="mt-0.5 size-4 shrink-0" />
            <span className="truncate">{status}</span>
          </span>
        ) : null}
        {card.bio_preview ? (
          <span className="line-clamp-2 text-sm break-words text-white/85">{card.bio_preview}</span>
        ) : null}
      </button>
    </div>
  );
}
