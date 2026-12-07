'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

import { Button } from '@/components/button';
import { PrivacyMapIllustration } from '@/components/illustrations';
import { useSyncLocation } from '@/features/discovery/api';

type Permission = 'unknown' | 'prompt' | 'granted' | 'denied';

/**
 * Povolenie polohy a jej synchronizácia (zaokrúhlená, iba v popredí). Zdieľajú ho Okolie
 * aj Karty. `ready` = poloha je na serveri a môžu sa načítať ľudia v okolí.
 */
export function useLocationGate() {
  const [permission, setPermission] = useState<Permission>('unknown');
  const syncLocation = useSyncLocation();

  // Ak už je poloha povolená, rovno ju zosynchronizuj (bez ďalšej otázky).
  useEffect(() => {
    const state: Promise<PermissionState> =
      'permissions' in navigator
        ? navigator.permissions
            .query({ name: 'geolocation' })
            .then((status) => status.state)
            .catch((): PermissionState => 'prompt')
        : Promise.resolve('prompt');
    void state.then((value) => setPermission(value));
  }, []);

  const { mutate: sync } = syncLocation;
  useEffect(() => {
    if (permission !== 'granted') return;
    sync(undefined, {
      // Prehliadač medzitým polohu zakázal – ukáž výzvu s vysvetlením.
      onError: (error) => {
        if (error.message === 'denied') setPermission('denied');
      },
    });
  }, [permission, sync]);

  const allowLocation = () => {
    syncLocation.mutate(undefined, {
      onSuccess: () => setPermission('granted'),
      onError: (error) => {
        if (error.message === 'denied') setPermission('denied');
      },
    });
  };

  return {
    permission,
    granted: permission === 'granted',
    ready: permission === 'granted' && syncLocation.isSuccess,
    /** Poloha sa nepodarila (timeout, sieť) – namiesto nekonečného načítavania ponúkni opakovanie. */
    failed: permission === 'granted' && syncLocation.isError,
    retry: () => sync(),
    allowLocation,
    isSyncing: syncLocation.isPending,
  };
}

/** Chybový stav s tlačidlom „Skúsiť znova“ (poloha alebo načítanie ľudí zlyhalo). */
export function LoadFailed({ message, onRetry }: { message: string; onRetry: () => void }) {
  const t = useTranslations('common');
  return (
    <div role="alert" className="flex flex-col items-center gap-3 px-4 py-10 text-center">
      <p className="text-muted max-w-xs">{message}</p>
      <Button variant="secondary" className="max-w-xs" onClick={onRetry}>
        {t('retry')}
      </Button>
    </div>
  );
}

/** Obrazovka s výzvou na povolenie polohy. */
export function LocationPrompt({
  denied,
  loading,
  onAllow,
}: {
  denied: boolean;
  loading: boolean;
  onAllow: () => void;
}) {
  const t = useTranslations('discovery');
  return (
    <section className="flex min-h-[70dvh] flex-col justify-center gap-4">
      <PrivacyMapIllustration className="mb-2 w-full" />
      <h1 className="text-2xl leading-tight font-extrabold tracking-tight">
        {t('location.permissionTitle')}
      </h1>
      <p className="text-muted">{denied ? t('location.denied') : t('location.permissionBody')}</p>
      <Button onClick={onAllow} loading={loading}>
        {t('location.allow')}
      </Button>
    </section>
  );
}
