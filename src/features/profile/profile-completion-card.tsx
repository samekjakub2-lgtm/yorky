'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';

import { Button } from '@/components/button';
import { useMyAlbums } from '@/features/albums/api';
import { useHasMyLocation, useSyncLocation } from '@/features/discovery/api';
import { useMyPhotos, type useMyProfile } from '@/features/profile/api';
import { parseLookingFor } from '@/features/profile/attributes';
import { type CompletionStep, profileCompletion } from '@/features/profile/profile-completion';
import { parsePrompts } from '@/features/profile/prompts';

type MyProfile = NonNullable<ReturnType<typeof useMyProfile>['data']>;
type EditStep = Exclude<CompletionStep, 'location'>;

/**
 * Ukazovateľ dokončenia profilu s jedným ďalším krokom – vidí ho iba majiteľ, pri 100 % zmizne.
 * Počíta sa z uložených údajov (nie z rozpísaného konceptu).
 */
export function ProfileCompletionCard({
  profile,
  onEdit,
}: {
  profile: MyProfile;
  /** Skočí na príslušnú časť úprav profilu. */
  onEdit: (step: EditStep) => void;
}) {
  const t = useTranslations('profile.completion');
  const photos = useMyPhotos();
  const albums = useMyAlbums();
  const hasLocation = useHasMyLocation();
  const syncLocation = useSyncLocation();
  const [locationError, setLocationError] = useState<'locationDenied' | 'locationFailed' | null>(
    null,
  );
  const barRef = useRef<HTMLSpanElement>(null);

  // Kým nevieme všetko, kartu neukážeme – inak by percentá pri načítaní poskakovali.
  const loaded = photos.isSuccess && albums.isSuccess && hasLocation.isSuccess;
  const { percent, next } = profileCompletion({
    photo:
      (photos.data ?? []).length > 0 ||
      (albums.data ?? []).some((album) => album.photos.length > 0),
    looking_for: parseLookingFor(profile.looking_for).length > 0,
    location: hasLocation.data === true,
    bio: (profile.bio ?? '').trim() !== '',
    prompt: parsePrompts(profile.prompts).length > 0,
  });

  // Šírka cez ref – atribút `style` v HTML by zablokovala CSP.
  useEffect(() => {
    if (barRef.current) barRef.current.style.width = `${percent}%`;
  }, [percent, loaded]);

  if (!loaded || !next) return null;

  const onAction = () => {
    if (next !== 'location') return onEdit(next);
    setLocationError(null);
    syncLocation.mutate(undefined, {
      onError: (error) =>
        setLocationError(error.message === 'denied' ? 'locationDenied' : 'locationFailed'),
    });
  };

  return (
    <section
      aria-labelledby="completion-title"
      className="bg-surface mb-5 flex flex-col gap-3 rounded-3xl p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h2 id="completion-title" className="font-semibold">
          {t('title', { percent })}
        </h2>
        <span className="text-muted text-xs">{t('ownerOnly')}</span>
      </div>
      <span
        aria-hidden
        className="block h-2 overflow-hidden rounded-full bg-black/10 dark:bg-white/15">
        <span ref={barRef} className="bg-brand block h-full w-0 rounded-full" />
      </span>
      <p className="text-sm">
        <span className="font-semibold">{t('next')}</span> {t(`steps.${next}.text`)}
      </p>
      <Button onClick={onAction} loading={syncLocation.isPending}>
        {t(`steps.${next}.action`)}
      </Button>
      {next === 'location' && locationError ? (
        <p role="alert" className="text-sm text-red-600">
          {t(locationError)}
        </p>
      ) : null}
    </section>
  );
}
