'use client';

import { Heart, MapPin, MessageCircle, MessageCircleMore } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { AlbumBadge } from '@/components/album-badge';
import { OnlineDot, Tag } from '@/components/chip';
import { seededGradientClass } from '@/components/gradient-seed';
import { Photo } from '@/components/photo';
import { VerifiedBadge } from '@/components/verified-badge';
import { formatDistanceBucket } from '@/features/discovery/distance';
import { tileTags } from '@/features/discovery/nearby-highlights';
import { useToggleLike } from '@/features/likes/api';
import { useAttributeLabels } from '@/features/profile/attribute-labels';
import type { LookingFor, Role } from '@/features/profile/attributes';
import { TAP_EMOJI } from '@/features/taps/schemas';

type ProfileTileProps = {
  userId: string;
  displayName: string;
  age: number;
  distanceBucketKm: number | null;
  /** Aktívny za posledných 10 minút (rozhoduje server; pri inkognite/skrytí vždy false). */
  isOnline: boolean;
  role: Role | null;
  /** „Čo hľadám“ – na dlaždici bez fotky najviac 2 štítky (na mobile 1). */
  lookingFor?: readonly LookingFor[];
  /** Prvých ~90 znakov bio (server); zobrazí sa iba na dlaždici bez fotky. */
  bioPreview?: string | null;
  /** Profil mladší ako 7 dní (server vracia iba áno/nie, nikdy dátum). */
  isNew?: boolean;
  /** Aktívny status „Práve teraz“ (už preložený); null = žiadny. */
  status?: string | null;
  /** Moderátor overil, že fotky patria tomuto človeku (odznak „Overený“). */
  isVerified?: boolean;
  /** Má súkromný album viditeľný na profile (iba áno/nie zo servera). */
  hasAlbum?: boolean;
  /** Podpísané URL hlavnej fotky (krátka platnosť); bez fotky tmavý mesh s textom. */
  photoUrl?: string;
  /** Mobil: otvorí panel rýchlych akcií (žmurknutie, správa). */
  onQuickActions?: () => void;
  /** Desktop: pošle 👋 priamo z karty. */
  onWave?: () => void;
  /** Desktop: otvorí (alebo založí) konverzáciu. */
  onMessage?: () => void;
  /** Práve beží akcia pre túto kartu (žmurknutie alebo otváranie chatu). */
  actionPending?: boolean;
};

export function ProfileTile({
  userId,
  displayName,
  age,
  distanceBucketKm,
  isOnline,
  role,
  lookingFor = [],
  bioPreview,
  isNew = false,
  status,
  isVerified = false,
  hasAlbum = false,
  photoUrl,
  onQuickActions,
  onWave,
  onMessage,
  actionPending = false,
}: ProfileTileProps) {
  const labels = useAttributeLabels();
  const t = useTranslations('discovery');
  const tTile = useTranslations('discovery.tile');
  const tCommon = useTranslations('common');
  const like = useToggleLike();
  const liked = like.isLiked(userId);
  const hasPhoto = !!photoUrl;
  const bio = bioPreview?.trim();
  const roleLabel = labels.role(role);
  const tags = hasPhoto
    ? roleLabel
      ? [roleLabel]
      : []
    : tileTags(roleLabel, labels.lookingForLabels(lookingFor), 2);

  return (
    <article
      className={`${hasPhoto ? '' : `${seededGradientClass(userId)} tile-mesh`} bg-surface group relative isolate flex aspect-[3/4] flex-col justify-end overflow-hidden rounded-2xl p-2 text-white`}>
      {hasPhoto ? (
        <div className="absolute inset-0">
          <Photo src={photoUrl} alt={t('photoAlt', { name: displayName })} />
        </div>
      ) : (
        <span
          aria-hidden
          className="absolute inset-x-0 top-[14%] flex justify-center text-3xl font-extrabold text-white/90 sm:text-4xl">
          {displayName.trim().charAt(0).toUpperCase()}
        </span>
      )}
      <div
        aria-hidden
        className={`absolute inset-x-0 bottom-0 bg-linear-to-t from-black/70 to-transparent ${
          hasPhoto ? 'h-1/2' : 'h-3/4'
        }`}
      />
      {/* Celá dlaždica otvára detail profilu; tlačidlá ležia nad odkazom (z-10). */}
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
      {onQuickActions ? (
        // Mobil: jedno tlačidlo v rohu (tri ciele 44 px sa do ~110 px dlaždice nezmestia).
        <button
          type="button"
          onClick={onQuickActions}
          aria-label={tTile('quickActions', { name: displayName })}
          className="absolute right-0.5 bottom-0.5 z-10 flex size-11 items-center justify-center md:hidden">
          <span className="flex size-8 items-center justify-center rounded-full bg-black/30 text-sm backdrop-blur-sm">
            <span aria-hidden>{TAP_EMOJI.wave}</span>
          </span>
        </button>
      ) : null}
      {isOnline || isNew ? (
        <span className="pointer-events-none absolute top-2 left-2 flex items-center gap-1.5">
          {isOnline ? <OnlineDot label={labels.online} /> : null}
          {isNew ? (
            <span className="bg-brand text-on-brand rounded-md px-1.5 py-0.5 text-[0.6rem] leading-none font-extrabold tracking-wide">
              {tTile('new')}
            </span>
          ) : null}
        </span>
      ) : null}
      {status ? (
        <span className="pointer-events-none relative mb-1 flex max-w-full items-center gap-1 self-start rounded-full bg-black/45 px-1.5 py-0.5 text-[0.7rem] leading-tight font-semibold backdrop-blur-sm">
          <MessageCircleMore aria-hidden className="size-3 shrink-0" />
          <span className="sr-only">{t('statusLabel')}</span>
          <span className="truncate">{status}</span>
        </span>
      ) : null}
      {tags.length > 0 ? (
        <span className="pointer-events-none relative mb-1 flex max-w-full gap-1 overflow-hidden">
          {tags.map((tag, index) => (
            // Na mobile (3 stĺpce) iba prvý štítok.
            <span
              key={tag}
              className={`min-w-0 shrink ${index > 0 ? 'hidden sm:inline-flex' : ''}`}>
              <Tag tone="onPhoto">{tag}</Tag>
            </span>
          ))}
        </span>
      ) : null}
      {!hasPhoto && bio ? (
        <p className="pointer-events-none relative mb-1 line-clamp-2 text-[0.7rem] leading-snug text-white/85 sm:text-xs">
          {bio}
        </p>
      ) : null}
      <p className="pointer-events-none relative flex items-center gap-1 pr-7 text-sm font-bold md:pr-0">
        <span className="truncate">{tCommon('nameAge', { name: displayName, age })}</span>
        {isVerified ? <VerifiedBadge label={t('verified')} size="sm" /> : null}
        {hasAlbum ? <AlbumBadge label={tTile('hasAlbum')} /> : null}
      </p>
      <p className="pointer-events-none relative flex items-center gap-0.5 pr-7 text-xs text-white/85 md:pr-0">
        <MapPin aria-hidden className="size-3 shrink-0" />
        <span className="truncate">{formatDistanceBucket(t, distanceBucketKm)}</span>
      </p>
      {onWave || onMessage ? (
        // Desktop: spodná lišta karty. Pri myši sa ukáže pri hoveri alebo fokuse z klávesnice,
        // na dotykových zariadeniach (hover: none) je viditeľná stále – nič nie je iba na hover.
        <div className="tile-actions relative z-10 hidden gap-1.5 md:flex">
          {onWave ? (
            <button
              type="button"
              onClick={onWave}
              disabled={actionPending}
              aria-label={tTile('wave', { name: displayName })}
              className="flex h-11 min-w-0 flex-1 items-center justify-center gap-1 rounded-full bg-white/15 text-sm font-semibold whitespace-nowrap backdrop-blur-sm transition-colors hover:bg-white/25 disabled:opacity-50">
              <span aria-hidden>{TAP_EMOJI.wave}</span>
              <span className="hidden lg:inline">{tTile('waveShort')}</span>
            </button>
          ) : null}
          {onMessage ? (
            <button
              type="button"
              onClick={onMessage}
              disabled={actionPending}
              aria-label={tTile('message', { name: displayName })}
              className="flex h-11 min-w-0 flex-1 items-center justify-center gap-1 rounded-full bg-white/15 text-sm font-semibold whitespace-nowrap backdrop-blur-sm transition-colors hover:bg-white/25 disabled:opacity-50">
              <MessageCircle aria-hidden className="size-4" />
              <span className="hidden lg:inline">{tTile('chatShort')}</span>
            </button>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}
