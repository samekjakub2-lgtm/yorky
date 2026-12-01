'use client';

import { SlidersHorizontal } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

import { Button } from '@/components/button';
import { EmptyState } from '@/components/empty-state';
import { PrivacyMapIllustration, QuietStreetIllustration } from '@/components/illustrations';
import { PageHeader } from '@/components/page-header';
import { useNearbyProfiles, useSyncLocation } from '@/features/discovery/api';
import {
  countActiveFilters,
  type DiscoveryFilters,
  EMPTY_FILTERS,
} from '@/features/discovery/filters';
import { FiltersSheet } from '@/features/discovery/filters-sheet';
import { ProfileTile } from '@/features/discovery/profile-tile';
import { parseRole } from '@/features/profile/attributes';
import { useSignedPhotoUrls } from '@/features/profile/api';
import { StatusButton } from '@/features/status/status-button';
import { useStatusLabel } from '@/features/status/status-label';

type Permission = 'unknown' | 'prompt' | 'granted' | 'denied';

export function DiscoverView() {
  const t = useTranslations('discovery');
  const statusLabel = useStatusLabel();
  const [permission, setPermission] = useState<Permission>('unknown');
  const syncLocation = useSyncLocation();
  // Filtre iba v pamäti (nie v URL ani localStorage) – mohli by prezradiť preferencie.
  const [filters, setFilters] = useState<DiscoveryFilters>(EMPTY_FILTERS);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const activeFilters = countActiveFilters(filters);
  const nearby = useNearbyProfiles(permission === 'granted' && syncLocation.isSuccess, filters);
  // Hlavné fotky všetkých dlaždíc jednou dávkovou požiadavkou na podpísané URL.
  const photoUrls = useSignedPhotoUrls(
    (nearby.data ?? []).flatMap((p) => (p.primary_photo_path ? [p.primary_photo_path] : [])),
  );

  // Ak už je poloha povolená, rovno ju zosynchronizuj (bez ďalšej otázky).
  useEffect(() => {
    const state: Promise<PermissionState> =
      'permissions' in navigator
        ? navigator.permissions.query({ name: 'geolocation' }).then((status) => status.state)
        : Promise.resolve('prompt');
    void state.then((value) => setPermission(value));
  }, []);

  const { mutate: sync } = syncLocation;
  useEffect(() => {
    if (permission === 'granted') sync();
  }, [permission, sync]);

  const allowLocation = () => {
    syncLocation.mutate(undefined, {
      onSuccess: () => setPermission('granted'),
      onError: (error) => {
        if (error.message === 'denied') setPermission('denied');
      },
    });
  };

  if (permission !== 'granted') {
    return (
      <section className="flex min-h-[70dvh] flex-col justify-center gap-4">
        <PrivacyMapIllustration className="mb-2 w-full" />
        <h1 className="text-2xl leading-tight font-extrabold tracking-tight">
          {t('location.permissionTitle')}
        </h1>
        <p className="text-muted">
          {permission === 'denied' ? t('location.denied') : t('location.permissionBody')}
        </p>
        <Button onClick={allowLocation} loading={syncLocation.isPending}>
          {t('location.allow')}
        </Button>
      </section>
    );
  }

  const people = nearby.data ?? [];

  return (
    <>
      <PageHeader title={t('title')}>
        <div className="flex items-center gap-2">
          {nearby.isPending ? null : (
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
                className="bg-brand absolute -top-0.5 -right-0.5 flex size-5 items-center justify-center rounded-full text-[0.7rem] font-bold text-white">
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
      {nearby.isPending ? (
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
            <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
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
