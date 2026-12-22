'use client';

import { SlidersHorizontal } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { Button } from '@/components/button';
import { EmptyState } from '@/components/empty-state';
import { QuietStreetIllustration } from '@/components/illustrations';
import { PageHeader } from '@/components/page-header';
import { useFartherProfiles, useNearbyProfiles } from '@/features/discovery/api';
import { countActiveFilters, EMPTY_FILTERS } from '@/features/discovery/filters';
import { useDiscoveryFilters } from '@/features/discovery/filters-context';
import { FiltersSheet } from '@/features/discovery/filters-sheet';
import { LoadFailed, LocationPrompt, useLocationGate } from '@/features/discovery/location-gate';
import { DiscoverAside } from '@/features/discovery/discover-aside';
import { pickNewcomers } from '@/features/discovery/nearby-highlights';
import { PeopleGrid } from '@/features/discovery/people-grid';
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
  // Sekcia „Ďalej od teba“ má vlastnú dávku URL – inak by sa po jej načítaní podpisovali znova
  // aj fotky v mriežke okolia.
  const farther = useFartherProfiles(location.ready, filters);
  const fartherPeople = farther.data ?? [];
  const fartherPhotoUrls = useSignedPhotoUrls(
    fartherPeople.flatMap((p) => (p.primary_photo_path ? [p.primary_photo_path] : [])),
  );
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
  const gridProps = { actions, onQuickActions: setQuickFor };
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
            {people.length > 0 ? (
              <PeopleGrid people={people} photoUrls={photoUrls.data} {...gridProps} />
            ) : farther.isLoading ? (
              <p className="text-muted">{t('loading')}</p>
            ) : fartherPeople.length > 0 ? (
              // Nikto do 100 km, ale máme koho ukázať ďalej – namiesto prázdnej obrazovky jedna veta.
              <div className="flex flex-wrap items-center gap-x-3">
                <p className="text-muted py-2">
                  {activeFilters > 0 ? t('farther.emptyFiltered') : t('farther.emptyNearby')}
                </p>
                {activeFilters > 0 ? (
                  <button
                    type="button"
                    onClick={() => setFilters(EMPTY_FILTERS)}
                    className="text-accent min-h-11 text-sm font-semibold">
                    {t('filters.reset')}
                  </button>
                ) : null}
              </div>
            ) : activeFilters > 0 ? (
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
            )}
            {fartherPeople.length > 0 ? (
              <section
                aria-labelledby="farther-title"
                className="border-foreground/10 mt-6 flex flex-col gap-3 border-t pt-5">
                <div className="flex flex-col gap-1">
                  <h2 id="farther-title" className="text-lg font-bold">
                    {t('farther.title')}
                  </h2>
                  <p className="text-muted text-sm">{t('farther.body')}</p>
                </div>
                <PeopleGrid
                  people={fartherPeople}
                  photoUrls={fartherPhotoUrls.data}
                  {...gridProps}
                />
              </section>
            ) : null}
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
