'use client';

import { SlidersHorizontal } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { Button } from '@/components/button';
import { EmptyState } from '@/components/empty-state';
import { QuietStreetIllustration } from '@/components/illustrations';
import { PageHeader } from '@/components/page-header';
import { useUsersWithAlbums } from '@/features/albums/api';
import { useNearbyProfiles } from '@/features/discovery/api';
import { countActiveFilters, EMPTY_FILTERS } from '@/features/discovery/filters';
import { useDiscoveryFilters } from '@/features/discovery/filters-context';
import { FiltersSheet } from '@/features/discovery/filters-sheet';
import { LoadFailed, LocationPrompt, useLocationGate } from '@/features/discovery/location-gate';
import { DiscoverAside } from '@/features/discovery/discover-aside';
import { pickNewcomers } from '@/features/discovery/nearby-highlights';
import { ProfileTile } from '@/features/discovery/profile-tile';
import { ActionNotice, QuickActionsSheet, useTileActions } from '@/features/discovery/tile-actions';
import { useMyPhotos, useMyProfile, useSignedPhotoUrls } from '@/features/profile/api';
import { useStatusLabel } from '@/features/status/status-label';
import { StatusStories } from '@/features/status/status-stories';
import { useNearbyStories } from '@/features/stories/api';

export function DiscoverView() {
  const t = useTranslations('discovery');
  const tCommon = useTranslations('common');
  const statusLabel = useStatusLabel();
  const location = useLocationGate();
  // Filtre zdieľané s Kartami, iba v pamäti (nie v URL ani localStorage).
  const { filters, setFilters } = useDiscoveryFilters();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const activeFilters = countActiveFilters(filters);
  const nearby = useNearbyProfiles(location.ready, filters);
  const myProfile = useMyProfile();
  const myPhotos = useMyPhotos();
  const myPhotoPath = myPhotos.data?.[0]?.storage_path;
  // Príbehy (publikum určuje server – rovnaké ako Okolie, bez filtrov mriežky).
  const storiesQuery = useNearbyStories(location.ready);
  const storyAuthors = storiesQuery.data ?? [];
  // Hlavné fotky všetkých dlaždíc (aj moja do pásu „Práve teraz“) jednou dávkovou
  // požiadavkou na podpísané URL.
  const photoUrls = useSignedPhotoUrls([
    ...(nearby.data ?? []).flatMap((p) => (p.primary_photo_path ? [p.primary_photo_path] : [])),
    ...(myPhotoPath ? [myPhotoPath] : []),
    ...storyAuthors.flatMap((a) => (a.avatarPath ? [a.avatarPath] : [])),
  ]);
  // Odznak zámku – iba áno/nie pre ľudí na obrazovke (RPC users_with_albums).
  const withAlbums = useUsersWithAlbums((nearby.data ?? []).map((person) => person.id));
  const actions = useTileActions();
  const [quickFor, setQuickFor] = useState<{ id: string; displayName: string } | null>(null);

  if (!location.granted) {
    return (
      <LocationPrompt
        denied={location.permission === 'denied'}
        loading={location.isSyncing}
        onAllow={location.allowLocation}
      />
    );
  }

  const people = nearby.data ?? [];
  const photoUrlOf = (path: string | null | undefined) =>
    path ? photoUrls.data?.get(path) : undefined;
  const stripPeople = people.map((person) => ({
    id: person.id,
    displayName: person.display_name,
    status: statusLabel(person.status_preset, person.status_text),
    isOnline: person.is_online,
    photoUrl: photoUrlOf(person.primary_photo_path),
  }));

  return (
    // Desktop od xl: mriežka v strede + pravý panel (aktivita, noví v okolí, režim).
    <div className="xl:grid xl:grid-cols-[minmax(0,1fr)_18rem] xl:gap-8">
      <div className="min-w-0">
        <PageHeader title={t('title')}>
          <div className="flex items-center gap-2">
            {nearby.isPending || nearby.isError ? null : (
              <span className="bg-accent-soft text-accent rounded-full px-3 py-1 text-xs font-bold">
                {activeFilters > 0
                  ? t('results', { count: people.length })
                  : t('peopleNearby', { count: people.length })}
              </span>
            )}
            <button
              type="button"
              onClick={() => setFiltersOpen(true)}
              aria-label={
                activeFilters > 0
                  ? t('filters.openActive', { count: activeFilters })
                  : t('filters.open')
              }
              className={`relative flex size-11 shrink-0 items-center justify-center rounded-full ${
                activeFilters > 0 ? 'bg-accent-soft text-accent' : 'bg-surface'
              }`}>
              <SlidersHorizontal aria-hidden className="size-5" />
              {activeFilters > 0 ? (
                <span
                  aria-hidden
                  className="bg-brand text-on-brand absolute -top-0.5 -right-0.5 flex size-5 items-center justify-center rounded-full text-[0.7rem] font-bold">
                  {activeFilters}
                </span>
              ) : null}
            </button>
          </div>
        </PageHeader>
        <StatusStories
          me={
            myProfile.data
              ? {
                  id: myProfile.data.id,
                  displayName: myProfile.data.display_name,
                  photoUrl: photoUrlOf(myPhotoPath),
                }
              : null
          }
          people={nearby.isSuccess ? stripPeople : []}
          storyAuthors={storyAuthors}
          photoUrlOf={photoUrlOf}
        />
        <FiltersSheet
          open={filtersOpen}
          value={filters}
          onClose={() => setFiltersOpen(false)}
          onApply={(next) => {
            setFilters(next);
            setFiltersOpen(false);
          }}
        />
        {location.failed ? (
          <LoadFailed message={t('location.failed')} onRetry={location.retry} />
        ) : nearby.isError ? (
          <LoadFailed message={tCommon('errors.generic')} onRetry={() => void nearby.refetch()} />
        ) : nearby.isPending ? (
          <p className="text-muted">{t('loading')}</p>
        ) : (
          <>
            {people.length === 0 ? (
              activeFilters > 0 ? (
                <EmptyState
                  illustration={<QuietStreetIllustration />}
                  title={t('filters.emptyTitle')}
                  body={t('filters.emptyBody')}
                  action={
                    <Button variant="secondary" onClick={() => setFilters(EMPTY_FILTERS)}>
                      {t('filters.reset')}
                    </Button>
                  }
                />
              ) : (
                <EmptyState
                  illustration={<QuietStreetIllustration />}
                  title={t('empty')}
                  body={t('emptyBody')}
                />
              )
            ) : (
              <ul className="grid grid-cols-3 gap-2 md:gap-3 lg:grid-cols-4">
                {people.map((person) => (
                  <li key={person.id}>
                    <ProfileTile
                      userId={person.id}
                      displayName={person.display_name}
                      age={person.age}
                      distanceBucketKm={person.distance_bucket_km}
                      isOnline={person.is_online}
                      role={person.role}
                      status={statusLabel(person.status_preset, person.status_text)}
                      isVerified={person.is_verified}
                      hasAlbum={withAlbums.data?.has(person.id) === true}
                      lookingFor={person.looking_for ?? []}
                      bioPreview={person.bio_preview}
                      isNew={person.is_new}
                      photoUrl={photoUrlOf(person.primary_photo_path)}
                      onQuickActions={() =>
                        setQuickFor({ id: person.id, displayName: person.display_name })
                      }
                      onWave={() => void actions.sendTap(person.id, 'wave')}
                      onMessage={() => void actions.message(person.id)}
                      actionPending={actions.isPending(person.id)}
                    />
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
      <DiscoverAside newcomers={pickNewcomers(people)} photoUrls={photoUrls.data} />
      <QuickActionsSheet
        person={quickFor}
        onClose={() => setQuickFor(null)}
        onNotice={actions.setNotice}
        onMessage={(userId) => void actions.message(userId)}
        messagePending={actions.messagePending}
      />
      <ActionNotice message={actions.notice} />
    </div>
  );
}
