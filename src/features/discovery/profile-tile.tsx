'use client';

import { Heart, MapPin, MessageCircleMore } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { OnlineDot, Tag } from '@/components/chip';
import { seededGradient } from '@/components/gradient-seed';
import { Photo } from '@/components/photo';
import { VerifiedBadge } from '@/components/verified-badge';
import { formatDistanceBucket } from '@/features/discovery/distance';
import { useToggleLike } from '@/features/likes/api';
import { useAttributeLabels } from '@/features/profile/attribute-labels';
import type { Role } from '@/features/profile/attributes';

type ProfileTileProps = {
  userId: string;
  displayName: string;
  age: number;
  distanceBucketKm: number | null;
  /** Aktívny za posledných 10 minút (rozhoduje server; pri inkognite/skrytí vždy false). */
  isOnline: boolean;
  role: Role | null;
  /** Aktívny status „Práve teraz“ (už preložený); null = žiadny. */
  status?: string | null;
  /** Moderátor overil, že fotky patria tomuto človeku (odznak „Overený“). */
  isVerified?: boolean;
  /** Podpísané URL hlavnej fotky (krátka platnosť); bez fotky farebný prechod s iniciálou. */
  photoUrl?: string;
};

export function ProfileTile({
  userId,
  displayName,
  age,
  distanceBucketKm,
  isOnline,
  role,
  status,
  isVerified = false,
  photoUrl,
}: ProfileTileProps) {
  const labels = useAttributeLabels();
  const t = useTranslations('discovery');
  const tCommon = useTranslations('common');
  const like = useToggleLike();
  const liked = like.isLiked(userId);

  return (
    <article
      style={photoUrl ? undefined : { backgroundImage: seededGradient(userId) }}
      className="bg-surface relative flex aspect-[3/4] flex-col justify-end overflow-hidden rounded-2xl p-2 text-white">
      {photoUrl ? (
        <div className="absolute inset-0">
          <Photo src={photoUrl} alt={t('photoAlt', { name: displayName })} />
        </div>
      ) : (
        <span
          aria-hidden
          className="absolute inset-x-0 top-0 bottom-1/4 flex items-center justify-center text-4xl font-extrabold opacity-90">
          {displayName.trim().charAt(0).toUpperCase()}
        </span>
      )}
      <div
        aria-hidden
        className="absolute inset-x-0 bottom-0 h-1/2 bg-linear-to-t from-black/65 to-transparent"
      />
      {/* Celá dlaždica otvára detail profilu; tlačidlo srdca leží nad odkazom (z-10). */}
      <Link
        href={`/discover/${userId}`}
        aria-label={t('openProfile', { name: displayName })}
        className="absolute inset-0"
      />
      <button
        type="button"
        onClick={() => void like.toggle(userId).catch(() => undefined)}
        disabled={like.isPending(userId)}
        aria-pressed={liked}
        aria-label={liked ? t('liked') : t('like')}
        className="absolute top-0.5 right-0.5 z-10 flex size-11 items-center justify-center">
        <span className="flex size-8 items-center justify-center rounded-full bg-black/25 backdrop-blur-sm">
          <Heart
            aria-hidden
            className={`size-4 ${liked ? 'fill-accent text-accent' : 'text-white'}`}
            strokeWidth={2.4}
          />
        </span>
      </button>
      {isOnline ? (
        <OnlineDot
          label={labels.online}
          className="pointer-events-none absolute top-2.5 left-2.5"
        />
      ) : null}
      {status ? (
        <span className="pointer-events-none relative mb-1 flex max-w-full items-center gap-1 self-start rounded-full bg-black/45 px-1.5 py-0.5 text-[0.7rem] leading-tight font-semibold backdrop-blur-sm">
          <MessageCircleMore aria-hidden className="size-3 shrink-0" />
          <span className="sr-only">{t('statusLabel')}</span>
          <span className="truncate">{status}</span>
        </span>
      ) : null}
      {role ? (
        <span className="pointer-events-none relative mb-1 self-start">
          <Tag tone="onPhoto">{labels.roleShort(role)}</Tag>
        </span>
      ) : null}
      <p className="pointer-events-none relative flex items-center gap-1 text-sm font-bold">
        <span className="truncate">{tCommon('nameAge', { name: displayName, age })}</span>
        {isVerified ? <VerifiedBadge label={t('verified')} size="sm" /> : null}
      </p>
      <p className="pointer-events-none relative flex items-center gap-0.5 text-xs text-white/85">
        <MapPin aria-hidden className="size-3 shrink-0" />
        <span className="truncate">{formatDistanceBucket(t, distanceBucketKm)}</span>
      </p>
    </article>
  );
}
