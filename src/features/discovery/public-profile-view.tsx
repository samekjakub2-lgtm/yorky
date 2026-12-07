'use client';

import {
  ChevronLeft,
  ChevronRight,
  Heart,
  MapPin,
  MessageCircle,
  MessageCircleMore,
  Ruler,
  RulerDimensionLine,
  Weight,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useRef, useState } from 'react';

import { Button } from '@/components/button';
import { OnlineDot, Tag } from '@/components/chip';
import { seededGradientClass } from '@/components/gradient-seed';
import { Photo } from '@/components/photo';
import { VerifiedBadge } from '@/components/verified-badge';
import { useUserId } from '@/features/auth/user-context';
import { useStartConversation } from '@/features/chat/api';
import { formatDistanceBucket } from '@/features/discovery/distance';
import { useToggleLike } from '@/features/likes/api';
import { useProfile, useSignedPhotoUrls } from '@/features/profile/api';
import { useRecordProfileView } from '@/features/profile-views/api';
import { useAttributeLabels } from '@/features/profile/attribute-labels';
import { parseLookingFor, parseOrientation, parseRole } from '@/features/profile/attributes';
import { REPORT_REASONS, useBlockUser, useReportUser } from '@/features/safety/api';
import { useStatusLabel } from '@/features/status/status-label';
import { TapButtons } from '@/features/taps/tap-buttons';

/**
 * Detail cudzieho profilu. Dáta iba z RPC `get_profile` – verejné polia
 * (meno, vek, popis, výška, hmotnosť, dĺžka, fotky) a pásmo vzdialenosti; nikdy poloha.
 */
export function PublicProfileView({
  userId,
  embedded = false,
}: {
  userId: string;
  /**
   * Vložený náhľad (Profil → Náhľad profilu): bez odkazu späť a bez desktopového rozloženia
   * na dva stĺpce – obsah je presne ten istý, aký server (get_profile) vydá ostatným.
   */
  embedded?: boolean;
}) {
  const t = useTranslations('discovery');
  const tProfile = useTranslations('discovery.profile');
  const tSafety = useTranslations('safety');
  const tCommon = useTranslations('common');
  const router = useRouter();
  const labels = useAttributeLabels();
  const myId = useUserId();
  const profile = useProfile(userId);
  const photoPaths = profile.data?.photo_paths ?? [];
  const photoUrls = useSignedPhotoUrls(photoPaths);
  const like = useToggleLike();
  const startChat = useStartConversation();
  const block = useBlockUser();
  const report = useReportUser();
  const [notice, setNotice] = useState<string>();
  const [confirmBlock, setConfirmBlock] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [photoIndex, setPhotoIndex] = useState(0);
  const photoListRef = useRef<HTMLUListElement>(null);
  const [showVerifiedInfo, setShowVerifiedInfo] = useState(false);
  const statusLabel = useStatusLabel();
  const tTaps = useTranslations('taps');
  // Návštevu zapíše server až po úspešnom načítaní cudzieho profilu (inkognito = nič).
  useRecordProfileView(userId, profile.isSuccess && !!profile.data && userId !== myId);

  // Späť tam, odkiaľ používateľ prišiel (Okolie, chat, žmurknutia…); priamo otvorený
  // odkaz bez histórie vedie do Okolia.
  const backLink = embedded ? null : (
    <Link
      href="/discover"
      onClick={(event) => {
        if (window.history.length > 1) {
          event.preventDefault();
          router.back();
        }
      }}
      aria-label={tProfile('back')}
      className="flex size-11 shrink-0 items-center justify-center rounded-full bg-black/30 text-white backdrop-blur-sm">
      <ChevronLeft aria-hidden className="size-6" />
    </Link>
  );

  if (profile.isPending) {
    return <p className="text-muted pt-6">{tCommon('loading')}</p>;
  }

  if (profile.isError || !profile.data) {
    return (
      <div className="flex flex-col gap-4 pt-6">
        <p className="text-muted">
          {profile.isError ? tCommon('errors.generic') : tProfile('notFound')}
        </p>
        <Link href="/discover" className="text-accent min-h-11 font-semibold">
          {tProfile('back')}
        </Link>
      </div>
    );
  }

  const person = profile.data;
  const liked = like.isLiked(person.id);
  const isMe = person.id === myId;
  const role = parseRole(person.role);
  const orientation = parseOrientation(person.orientation);
  const lookingFor = parseLookingFor(person.looking_for);
  const status = statusLabel(person.status_preset, person.status_text);
  const tags = [
    ...(role ? [labels.role(role)] : []),
    ...(orientation ? [labels.orientation(orientation)] : []),
    ...lookingFor.map((value) => labels.lookingFor(value)),
  ];

  const onLike = async () => {
    try {
      const matchId = await like.toggle(person.id);
      if (matchId) setNotice(tProfile('match', { name: person.display_name }));
    } catch {
      setNotice(tCommon('errors.generic'));
    }
  };

  /** Posun galérie o jednu fotku (šípky na desktope). */
  const scrollPhotos = (step: 1 | -1) => {
    const el = photoListRef.current;
    if (el) el.scrollBy({ left: step * el.clientWidth, behavior: 'smooth' });
  };

  const onMessage = async () => {
    try {
      const conversationId = await startChat.mutateAsync(person.id);
      router.push(`/chat/${conversationId}`);
    } catch {
      setNotice(tCommon('errors.generic'));
    }
  };

  const onBlock = async () => {
    try {
      await block.mutateAsync(person.id);
      router.replace('/discover');
    } catch {
      setNotice(tCommon('errors.generic'));
    }
  };

  const onReport = async (reason: (typeof REPORT_REASONS)[number]) => {
    try {
      await report.mutateAsync({ reportedId: person.id, reason });
      setReportOpen(false);
      setNotice(tProfile('reported'));
    } catch {
      setNotice(tCommon('errors.generic'));
    }
  };

  return (
    <article
      className={
        embedded
          ? 'flex flex-col gap-4'
          : 'flex flex-col gap-4 pb-28 md:pb-24 lg:grid lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:items-start lg:gap-10 lg:pt-8 lg:pb-8'
      }>
      {/* Fotky: vodorovné listovanie prstom (scroll-snap), bez fotky farebný prechod s iniciálou. */}
      <div
        className={
          embedded
            ? 'relative overflow-hidden rounded-3xl'
            : 'relative -mx-4 -mt-[env(safe-area-inset-top)] md:mx-auto md:mt-6 md:w-full md:max-w-md md:overflow-hidden md:rounded-3xl lg:sticky lg:top-8 lg:mt-0 lg:max-w-none'
        }>
        {photoPaths.length > 0 ? (
          <ul
            ref={photoListRef}
            className="flex aspect-[3/4] snap-x snap-mandatory [scrollbar-width:none] overflow-x-auto"
            onScroll={(event) => {
              const el = event.currentTarget;
              setPhotoIndex(Math.round(el.scrollLeft / Math.max(el.clientWidth, 1)));
            }}>
            {photoPaths.map((path) => {
              const src = photoUrls.data?.get(path);
              return (
                <li key={path} className="bg-surface h-full w-full shrink-0 snap-center">
                  {src ? (
                    <Photo src={src} alt={t('photoAlt', { name: person.display_name })} />
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : (
          <div
            className={`${seededGradientClass(person.id)} flex aspect-[3/4] items-center justify-center text-7xl font-extrabold text-white/90`}>
            <span aria-hidden>{person.display_name.trim().charAt(0).toUpperCase()}</span>
          </div>
        )}
        {/* Šípky pre myš (desktop) – na dotykovej obrazovke stačí listovať prstom. */}
        {photoPaths.length > 1 ? (
          <>
            <button
              type="button"
              aria-label={t('prevPhoto')}
              disabled={photoIndex === 0}
              onClick={() => scrollPhotos(-1)}
              className="absolute top-1/2 left-2 hidden size-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur transition-opacity disabled:opacity-0 pointer-fine:flex">
              <ChevronLeft aria-hidden className="size-6" />
            </button>
            <button
              type="button"
              aria-label={t('nextPhoto')}
              disabled={photoIndex >= photoPaths.length - 1}
              onClick={() => scrollPhotos(1)}
              className="absolute top-1/2 right-2 hidden size-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur transition-opacity disabled:opacity-0 pointer-fine:flex">
              <ChevronRight aria-hidden className="size-6" />
            </button>
          </>
        ) : null}
        {backLink ? (
          <div className="absolute top-[calc(env(safe-area-inset-top)+0.5rem)] left-2">
            {backLink}
          </div>
        ) : null}
        {photoPaths.length > 1 ? (
          <div
            aria-hidden
            className="absolute inset-x-0 top-[calc(env(safe-area-inset-top)+0.5rem)] flex justify-center gap-1 px-16 pt-1">
            {photoPaths.map((path, index) => (
              <span
                key={path}
                className={`h-1 flex-1 rounded-full ${index === photoIndex ? 'bg-white' : 'bg-white/40'}`}
              />
            ))}
          </div>
        ) : null}
      </div>

      {/* Na desktope pravý stĺpec vedľa fotiek; na mobile iba pokračuje pod nimi. */}
      <div className="flex flex-col gap-4">
        <header className="flex flex-col gap-1 lg:order-first">
          <div className="flex items-center gap-1">
            <h1 className="text-[1.75rem] leading-tight font-extrabold tracking-tight">
              {tCommon('nameAge', { name: person.display_name, age: person.age })}
            </h1>
            {person.is_verified ? (
              <button
                type="button"
                onClick={() => setShowVerifiedInfo((v) => !v)}
                aria-expanded={showVerifiedInfo}
                aria-controls="verified-info"
                className="flex size-11 items-center justify-center">
                <VerifiedBadge label={t('verified')} />
              </button>
            ) : null}
          </div>
          {person.is_verified && showVerifiedInfo ? (
            <p id="verified-info" className="bg-surface rounded-xl px-3 py-2 text-sm">
              {t('verifiedInfo')}
            </p>
          ) : null}
          <p className="text-muted flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            {person.is_online ? (
              <span className="text-foreground flex items-center gap-1.5 font-semibold">
                <OnlineDot className="ring-0" />
                {labels.online}
              </span>
            ) : null}
            <span className="flex items-center gap-1">
              <MapPin aria-hidden className="size-4" />
              {formatDistanceBucket(t, person.distance_bucket_km)}
            </span>
            {person.height_cm ? (
              <span className="flex items-center gap-1">
                <Ruler aria-hidden className="size-4" />
                {tProfile('height', { cm: person.height_cm })}
              </span>
            ) : null}
            {person.weight_kg ? (
              <span className="flex items-center gap-1">
                <Weight aria-hidden className="size-4" />
                {tProfile('weight', { kg: person.weight_kg })}
              </span>
            ) : null}
            {person.penis_length_cm ? (
              <span className="flex items-center gap-1">
                <RulerDimensionLine aria-hidden className="size-4" />
                {tProfile('penisLength', { cm: person.penis_length_cm })}
              </span>
            ) : null}
          </p>
          {status ? (
            <p className="bg-accent-soft text-accent mt-2 flex items-start gap-2 self-start rounded-2xl px-3 py-2 text-sm font-semibold">
              <MessageCircleMore aria-hidden className="mt-0.5 size-4 shrink-0" />
              <span className="sr-only">{tProfile('statusLabel')}</span>
              <span className="break-words">{status}</span>
            </p>
          ) : null}
          {tags.length > 0 ? (
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {tags.map((tag) => (
                <li key={tag}>
                  <Tag>{tag}</Tag>
                </li>
              ))}
            </ul>
          ) : null}
        </header>

        {person.bio ? (
          <section className="flex flex-col gap-1">
            <h2 className="text-sm font-bold">{tProfile('about')}</h2>
            <p className="break-words whitespace-pre-wrap">{person.bio}</p>
          </section>
        ) : null}

        {isMe ? null : (
          <section className="flex flex-col gap-2">
            <h2 className="text-sm font-bold">{tTaps('title')}</h2>
            <TapButtons userId={person.id} canTap={person.can_tap} onNotice={setNotice} />
            {person.can_tap ? null : <p className="text-muted text-xs">{tTaps('alreadyTapped')}</p>}
          </section>
        )}

        {notice ? (
          <p
            role="status"
            className="bg-accent-soft text-accent rounded-2xl px-4 py-3 text-sm font-semibold">
            {notice}
          </p>
        ) : null}

        {isMe ? null : (
          <section className="flex flex-col gap-2 border-t border-black/5 pt-4 dark:border-white/10">
            {reportOpen ? (
              <div className="flex flex-col gap-2">
                <h2 className="text-sm font-bold">{tProfile('reportTitle')}</h2>
                {REPORT_REASONS.map((reason) => (
                  <Button
                    key={reason}
                    variant="secondary"
                    disabled={report.isPending}
                    onClick={() => void onReport(reason)}>
                    {tSafety(`reasons.${reason}`)}
                  </Button>
                ))}
                <Button variant="secondary" onClick={() => setReportOpen(false)}>
                  {tCommon('cancel')}
                </Button>
              </div>
            ) : confirmBlock ? (
              <div className="flex flex-col gap-2">
                <p className="text-sm">{tProfile('blockConfirm', { name: person.display_name })}</p>
                <Button variant="danger" loading={block.isPending} onClick={() => void onBlock()}>
                  {tSafety('block')}
                </Button>
                <Button variant="secondary" onClick={() => setConfirmBlock(false)}>
                  {tCommon('cancel')}
                </Button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <Button variant="secondary" onClick={() => setReportOpen(true)}>
                  {tSafety('report')}
                </Button>
                <Button variant="secondary" onClick={() => setConfirmBlock(true)}>
                  {tSafety('block')}
                </Button>
              </div>
            )}
          </section>
        )}

        {isMe ? null : (
          <div className="fixed inset-x-0 bottom-[calc(var(--bottom-nav)+env(safe-area-inset-bottom))] z-10 px-4 md:bottom-6 md:left-20 lg:static lg:order-first lg:px-0">
            <div className="mx-auto flex max-w-md gap-2 lg:mx-0">
              <button
                type="button"
                onClick={() => void onLike()}
                disabled={like.isPending(person.id)}
                aria-pressed={liked}
                aria-label={liked ? t('liked') : t('like')}
                className="bg-surface flex size-12 shrink-0 items-center justify-center rounded-2xl shadow-lg disabled:opacity-50">
                <Heart
                  aria-hidden
                  className={`size-6 ${liked ? 'fill-accent text-accent' : ''}`}
                  strokeWidth={2.4}
                />
              </button>
              <Button
                className="shadow-lg"
                loading={startChat.isPending}
                onClick={() => void onMessage()}>
                <MessageCircle aria-hidden className="mr-2 size-5" />
                {tProfile('message')}
              </Button>
            </div>
          </div>
        )}
      </div>
    </article>
  );
}
