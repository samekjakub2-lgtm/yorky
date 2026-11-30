'use client';

import { Eye, Lock } from 'lucide-react';
import Link from 'next/link';
import { useFormatter, useNow, useTranslations } from 'next-intl';

import { Avatar } from '@/components/avatar';
import { EmptyState } from '@/components/empty-state';
import { QuietStreetIllustration } from '@/components/illustrations';
import { seededGradient } from '@/components/gradient-seed';
import { useProfileViews, useProfileViewsSummary } from '@/features/profile-views/api';

/** Zástupné „rozmazané“ dlaždice pre Free – iba farby z indexu, žiadne skutočné údaje. */
const PLACEHOLDER_SEEDS = ['view-a', 'view-b', 'view-c', 'view-d'];

/**
 * Kto si pozrel môj profil (7 dní). Prémium: zoznam zo servera. Free: iba počet
 * a zástupné dlaždice – zoznam sa bez prémia ani nevyžiada (a server by ho odmietol).
 */
export function ProfileViewsSection({ isPremium }: { isPremium: boolean }) {
  const t = useTranslations('profileViews');
  const tCommon = useTranslations('common');
  const tProfile = useTranslations('profile');
  const format = useFormatter();
  const now = useNow({ updateInterval: 60_000 });
  const summary = useProfileViewsSummary();
  const views = useProfileViews(isPremium);
  const count = summary.data ?? 0;

  if (!isPremium) {
    return (
      <div className="flex flex-col gap-4">
        <p className="text-lg font-semibold">
          {summary.isPending ? tCommon('loading') : t('count', { count })}
        </p>
        {count > 0 ? (
          <ul aria-hidden className="grid grid-cols-4 gap-2">
            {PLACEHOLDER_SEEDS.slice(0, Math.min(count, PLACEHOLDER_SEEDS.length)).map((seed) => (
              <li
                key={seed}
                style={{ backgroundImage: seededGradient(seed) }}
                className="aspect-square rounded-2xl opacity-80 blur-[6px]"
              />
            ))}
          </ul>
        ) : null}
        <p className="bg-accent-soft flex items-center gap-3 rounded-2xl p-4 text-sm font-medium">
          <Lock aria-hidden className="text-accent size-5 shrink-0" />
          {t('premiumOnly')}
        </p>
        <p className="text-muted text-xs">{t('incognitoHint')}</p>
      </div>
    );
  }

  if (views.isPending) return <p className="text-muted">{tCommon('loading')}</p>;
  if (views.isError) return <p className="text-muted">{tCommon('errors.generic')}</p>;

  return (
    <div className="flex flex-col gap-3">
      {views.data.length === 0 ? (
        <EmptyState
          illustration={<QuietStreetIllustration />}
          title={t('emptyTitle')}
          body={t('empty')}
        />
      ) : (
        <ul className="flex flex-col gap-2">
          {views.data.map((view) => (
            <li key={view.user_id}>
              <Link
                href={`/discover/${view.user_id}`}
                className="bg-surface flex min-h-11 items-center gap-3 rounded-2xl p-3">
                <Avatar name={view.display_name} seed={view.user_id} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate font-medium">
                    {tCommon('nameAge', {
                      name: view.display_name,
                      age: tProfile('age', { count: view.age }),
                    })}
                  </span>
                  <span className="text-muted flex items-center gap-1 text-sm">
                    <Eye aria-hidden className="size-4" />
                    {format.relativeTime(new Date(view.viewed_at), now)}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <p className="text-muted text-xs">{t('retention')}</p>
    </div>
  );
}
