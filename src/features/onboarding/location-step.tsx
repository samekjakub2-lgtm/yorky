'use client';

import { EyeOff, MapPin, Ruler } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { Button } from '@/components/button';
import { PrivacyMapIllustration } from '@/components/illustrations';
import { useSyncLocation } from '@/features/discovery/api';
import { SkipButton } from '@/features/onboarding/skip-button';

const POINTS = [
  { Icon: Ruler, key: 'point1' },
  { Icon: MapPin, key: 'point2' },
  { Icon: EyeOff, key: 'point3' },
] as const;

/** Krok 3: poloha. Prehliadač sa pýta na povolenie až po ťuknutí na tlačidlo. */
export function LocationStep({ onNext }: { onNext: () => void }) {
  const t = useTranslations('onboarding.steps');
  const sync = useSyncLocation();
  const [error, setError] = useState<'denied' | 'failed' | null>(null);

  const allow = () => {
    setError(null);
    sync.mutate(undefined, {
      onSuccess: onNext,
      onError: (e) => setError(e.message === 'denied' ? 'denied' : 'failed'),
    });
  };

  return (
    <>
      <PrivacyMapIllustration className="w-full" />
      <ul className="flex flex-col gap-3">
        {POINTS.map(({ Icon, key }) => (
          <li key={key} className="flex items-start gap-3 text-sm">
            <Icon aria-hidden className="text-accent size-5 shrink-0" />
            {t(`location.${key}`)}
          </li>
        ))}
      </ul>
      {error ? (
        <p role="alert" className="text-sm text-red-600">
          {t(`location.${error}`)}
        </p>
      ) : null}
      <div className="flex flex-col gap-1">
        {error === 'denied' ? (
          <Button onClick={onNext}>{t('location.without')}</Button>
        ) : (
          <>
            <Button onClick={allow} loading={sync.isPending}>
              {t('location.allow')}
            </Button>
            <SkipButton onClick={onNext} disabled={sync.isPending} />
          </>
        )}
      </div>
    </>
  );
}
