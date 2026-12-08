'use client';

import { Camera, Crown, Eye, ImagePlus, MessageCircleMore, Plus, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { type ReactNode, useState } from 'react';

import { BottomSheet } from '@/components/bottom-sheet';
import { seededGradientClass } from '@/components/gradient-seed';
import { Photo } from '@/components/photo';
import { VerifiedBadge } from '@/components/verified-badge';
import { PublicProfileView } from '@/features/discovery/public-profile-view';
import { PremiumCard } from '@/features/premium/premium-card';
import { usePremium } from '@/features/premium/use-premium';
import { useMyPhotos, useSignedPhotoUrls } from '@/features/profile/api';
import { ProfilePhotoPicker } from '@/features/profile/profile-photo-picker';
import { ageOn } from '@/features/profile/schemas';
import { useMyStatus } from '@/features/status/api';
import { useStatusLabel } from '@/features/status/status-label';
import { StatusSheet } from '@/features/status/status-sheet';
import { useMyStories } from '@/features/stories/api';
import type { StoryAuthor } from '@/features/stories/group';
import { StoryComposer } from '@/features/stories/story-composer';
import { StoryViewer } from '@/features/stories/story-viewer';
import { useVerificationStatus } from '@/features/verification/api';

const pillClass = (active: boolean) =>
  `flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-bold whitespace-nowrap ${
    active ? 'bg-accent-soft text-accent' : 'bg-surface text-foreground'
  }`;

function Pill({
  active,
  icon,
  children,
  href,
  onClick,
}: {
  active: boolean;
  icon: ReactNode;
  children: ReactNode;
  href?: string;
  onClick?: () => void;
}) {
  return href ? (
    <Link href={href} className={pillClass(active)}>
      {icon}
      {children}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className={pillClass(active)}>
      {icon}
      {children}
    </button>
  );
}

function AvatarFace({ seed, name, photoUrl }: { seed: string; name: string; photoUrl?: string }) {
  return (
    <span
      className={`${seededGradientClass(seed)} relative flex size-full items-center justify-center overflow-hidden rounded-full text-2xl font-bold text-white`}>
      {photoUrl ? (
        <Photo src={photoUrl} alt="" />
      ) : (
        <span aria-hidden>{name.trim().charAt(0).toUpperCase()}</span>
      )}
    </span>
  );
}

/**
 * Hlavička Profilu: hlavná fotka, meno, vek, riadok odznakov (Overený, Prémium, Práve teraz)
 * a „Náhľad profilu“ – presne to, čo server (get_profile) ukáže ostatným v Okolí.
 */
export function ProfileHeader({
  profile,
  hasUnsavedChanges,
}: {
  profile: { id: string; display_name: string; birth_date: string };
  hasUnsavedChanges: boolean;
}) {
  const t = useTranslations('profile.header');
  const tCommon = useTranslations('common');
  const label = useStatusLabel();
  const photos = useMyPhotos();
  const mainPath = photos.data?.[0]?.storage_path;
  const urls = useSignedPhotoUrls(mainPath ? [mainPath] : []);
  const photoUrl = mainPath ? urls.data?.get(mainPath) : undefined;
  const verification = useVerificationStatus();
  const premium = usePremium();
  const status = useMyStatus();
  const statusText = status ? label(status.preset, status.text) : null;
  const [sheet, setSheet] = useState<
    'status' | 'premium' | 'preview' | 'story' | 'composer' | 'photo' | null
  >(null);
  const tStories = useTranslations('stories');
  const myStories = useMyStories();
  const stories = myStories.data ?? [];
  const hasStories = stories.length > 0;
  const totalViews = stories.reduce((sum, s) => sum + s.view_count, 0);
  const myAuthor: StoryAuthor[] =
    stories.length > 0
      ? [
          {
            userId: profile.id,
            displayName: profile.display_name,
            age: null,
            avatarPath: mainPath ?? null,
            isVerified: false,
            distanceBucketKm: null,
            isMine: true,
            allSeen: true,
            stories: stories.map((s) => ({
              id: s.id,
              photoPath: s.photo_path,
              caption: s.caption,
              seen: true,
            })),
          },
        ]
      : [];

  const isVerified = verification.data?.isVerified === true;
  const verificationPending = verification.data?.request?.status === 'pending';
  const isPremium = premium.data === true;

  return (
    <header className="mb-5 flex flex-col gap-4">
      <div className="flex items-center gap-4">
        {/* Klik na fotku: s aktívnym príbehom ho prehrá (ako v Okolí), inak otvorí pridanie príbehu. */}
        <button
          type="button"
          onClick={() => setSheet(hasStories ? 'story' : 'composer')}
          aria-label={
            hasStories ? tStories('viewMine', { count: stories.length }) : tStories('add')
          }
          className="relative shrink-0 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--background)]">
          {hasStories ? (
            <span className="bg-brand story-glow flex size-[4.75rem] items-center justify-center rounded-full p-[3px]">
              <span className="bg-background flex size-full items-center justify-center rounded-full p-[2px]">
                <AvatarFace seed={profile.id} name={profile.display_name} photoUrl={photoUrl} />
              </span>
            </span>
          ) : (
            <span className="flex size-[4.5rem] rounded-full ring-2 ring-[var(--accent-2)] ring-offset-2 ring-offset-[var(--background)]">
              <AvatarFace seed={profile.id} name={profile.display_name} photoUrl={photoUrl} />
            </span>
          )}
          {hasStories ? null : (
            <span
              aria-hidden
              className="bg-brand text-on-brand ring-background absolute -right-0.5 -bottom-0.5 flex size-6 items-center justify-center rounded-full ring-2">
              <Plus className="size-4" />
            </span>
          )}
        </button>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h1 className="flex items-center gap-1 text-2xl leading-tight font-extrabold tracking-tight">
            <span className="truncate">
              {tCommon('nameAge', { name: profile.display_name, age: ageOn(profile.birth_date) })}
            </span>
            {isVerified ? <VerifiedBadge label={t('verified')} /> : null}
          </h1>
          <div className="flex flex-wrap items-center gap-x-4">
            <button
              type="button"
              onClick={() => setSheet('preview')}
              className="text-accent flex min-h-11 items-center gap-1.5 text-sm font-semibold">
              <Eye aria-hidden className="size-4" />
              {t('preview')}
            </button>
            {(photos.data?.length ?? 0) > 1 ? (
              <button
                type="button"
                onClick={() => setSheet('photo')}
                className="text-muted flex min-h-11 items-center gap-1.5 text-sm font-semibold">
                <Camera aria-hidden className="size-4" />
                {t('changePhoto')}
              </button>
            ) : null}
          </div>
        </div>
      </div>

      <ul
        aria-label={t('badgesLabel')}
        className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:px-0">
        <li>
          <Pill
            active={isVerified}
            href="/profile/overenie"
            icon={<ShieldCheck aria-hidden className="size-4" />}>
            {isVerified
              ? t('verified')
              : verificationPending
                ? t('verificationPending')
                : t('verify')}
          </Pill>
        </li>
        <li>
          <Pill
            active={isPremium}
            onClick={() => setSheet('premium')}
            icon={<Crown aria-hidden className="size-4" />}>
            {isPremium ? t('premiumActive') : t('premiumActivate')}
          </Pill>
        </li>
        <li>
          <Pill
            active={stories.length > 0}
            onClick={() => setSheet(stories.length > 0 ? 'story' : 'composer')}
            icon={<ImagePlus aria-hidden className="size-4" />}>
            {stories.length > 0
              ? tStories('badge', {
                  count: stories.length,
                  views: tStories('views', { count: totalViews }),
                })
              : tStories('add')}
          </Pill>
        </li>
        <li className="min-w-0">
          <Pill
            active={!!statusText}
            onClick={() => setSheet('status')}
            icon={
              statusText ? (
                <MessageCircleMore aria-hidden className="size-4 shrink-0" />
              ) : (
                <Plus aria-hidden className="size-4 shrink-0" />
              )
            }>
            <span className="max-w-[12rem] truncate">{statusText ?? t('statusSet')}</span>
          </Pill>
        </li>
      </ul>

      <StatusSheet open={sheet === 'status'} onClose={() => setSheet(null)} />
      <ProfilePhotoPicker open={sheet === 'photo'} onClose={() => setSheet(null)} />
      <StoryComposer
        open={sheet === 'composer'}
        userId={profile.id}
        onClose={() => setSheet(null)}
      />
      <StoryViewer
        authors={myAuthor}
        start={sheet === 'story' && myAuthor.length > 0 ? { author: 0, story: 0 } : null}
        photoUrlOf={(path) => (path && path === mainPath ? photoUrl : undefined)}
        onClose={() => setSheet(null)}
      />
      <BottomSheet
        open={sheet === 'premium'}
        title={t('premiumTitle')}
        closeLabel={tCommon('close')}
        onClose={() => setSheet(null)}>
        <div className="flex flex-col gap-3 pb-[env(safe-area-inset-bottom)]">
          <PremiumCard />
          {isPremium ? null : <p className="text-muted text-sm">{t('premiumSoon')}</p>}
        </div>
      </BottomSheet>
      <BottomSheet
        open={sheet === 'preview'}
        title={t('previewTitle')}
        closeLabel={tCommon('close')}
        onClose={() => setSheet(null)}>
        <div className="flex flex-col gap-3 pb-[env(safe-area-inset-bottom)]">
          <p className="text-muted text-sm">
            {hasUnsavedChanges ? t('previewUnsaved') : t('previewHint')}
          </p>
          {/* Mount iba pri otvorení – načíta čerstvé dáta z get_profile. */}
          {sheet === 'preview' ? <PublicProfileView userId={profile.id} embedded /> : null}
        </div>
      </BottomSheet>
    </header>
  );
}
