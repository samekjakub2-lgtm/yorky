'use client';

import { SlidersHorizontal } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { Button } from '@/components/button';
import { EmptyState } from '@/components/empty-state';
import { QuietStreetIllustration } from '@/components/illustrations';
import { PageHeader } from '@/components/page-header';
import { useNearbyProfiles } from '@/features/discovery/api';
import { countActiveFilters, EMPTY_FILTERS } from '@/features/discovery/filters';
import { useDiscoveryFilters } from '@/features/discovery/filters-context';
import { FiltersSheet } from '@/features/discovery/filters-sheet';
import { LoadFailed, LocationPrompt, useLocationGate } from '@/features/discovery/location-gate';
import { ProfileTile } from '@/features/discovery/profile-tile';
import { parseRole } from '@/features/profile/attributes';
import { useSignedPhotoUrls } from '@/features/profile/api';
import { StatusButton } from '@/features/status/status-button';
import { useStatusLabel } from '@/features/status/status-label';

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
  // Hlavné fotky všetkých dlaždíc jednou dávkovou požiadavkou na podpísané URL.
  const photoUrls = useSignedPhotoUrls(
    (nearby.data ?? []).flatMap((p) => (p.primary_photo_path ? [p.primary_photo_path] : [])),
  );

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

  return (
    <>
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
      <div className="mb-3 flex">
        <StatusButton />
      </div>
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
            <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:gap-3 lg:grid-cols-5 xl:grid-cols-6">
              {people.map((person) => (
                <li key={person.id}>
                  <ProfileTile
                    userId={person.id}
                    displayName={person.display_name}
                    age={person.age}
                    distanceBucketKm={person.distance_bucket_km}
                    isOnline={person.is_online}
                    role={parseRole(person.role)}
                    status={statusLabel(person.status_preset, person.status_text)}
                    isVerified={person.is_verified}
                    photoUrl={
                      person.primary_photo_path
                        ? photoUrls.data?.get(person.primary_photo_path)
                        : undefined
                    }
                  />
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </>
  );
}
