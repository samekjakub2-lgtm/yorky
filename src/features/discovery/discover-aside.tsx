'use client';

import { useQueryClient } from '@tanstack/react-query';
import { ChevronRight, Eye, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { type ReactNode, useState, useTransition } from 'react';

import { Avatar } from '@/components/avatar';
import { Switch } from '@/components/switch';
import { formatDistanceBucket } from '@/features/discovery/distance';
import { countRecentTaps, type NearbyPerson } from '@/features/discovery/nearby-highlights';
import { usePremium } from '@/features/premium/use-premium';
import { updateMyProfile } from '@/features/profile/actions';
import { profileKeys, useMyProfile } from '@/features/profile/api';
import { useProfileViewsSummary } from '@/features/profile-views/api';
import { useReceivedTaps } from '@/features/taps/api';
import { TAP_EMOJI } from '@/features/taps/schemas';

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="bg-surface flex flex-col gap-3 rounded-3xl p-4">
      <h2 className="text-sm font-bold">{title}</h2>
      {children}
    </section>
  );
}

function ActivityCard() {
  const t = useTranslations('discovery.aside');
  const views = useProfileViewsSummary();
  const taps = useReceivedTaps();
  const tapCount = taps.data ? countRecentTaps(taps.data) : null;

  const rows = [
    {
      href: '/likes?tab=views',
      icon: <Eye aria-hidden className="text-accent size-5" />,
      label: views.data === undefined ? '–' : t('views', { count: views.data }),
    },
    {
      href: '/likes?tab=taps',
      icon: (
        <span aria-hidden className="text-lg leading-none">
          {TAP_EMOJI.wave}
        </span>
      ),
      label: tapCount === null ? '–' : t('taps', { count: tapCount }),
    },
  ];

  return (
    <Card title={t('activityTitle')}>
      <ul className="flex flex-col">
        {rows.map((row) => (
          <li key={row.href}>
            <Link
              href={row.href}
              className="hover:bg-background/60 -mx-2 flex min-h-11 items-center gap-3 rounded-2xl px-2 text-sm font-semibold">
              <span className="flex size-6 items-center justify-center">{row.icon}</span>
              <span className="flex-1">{row.label}</span>
              <ChevronRight aria-hidden className="text-muted size-4" />
            </Link>
          </li>
        ))}
      </ul>
      <p className="text-muted text-xs">{t('activityHint')}</p>
    </Card>
  );
}

function NewcomersCard({
  people,
  photoUrls,
}: {
  people: readonly NearbyPerson[];
  photoUrls: ReadonlyMap<string, string> | undefined;
}) {
  const t = useTranslations('discovery.aside');
  const tDiscovery = useTranslations('discovery');
  const tCommon = useTranslations('common');

  return (
    <Card title={t('newTitle')}>
      {people.length === 0 ? (
        <p className="text-muted text-sm">{t('newEmpty')}</p>
      ) : (
        <ul className="flex flex-col">
          {people.map((person) => (
            <li key={person.id}>
              <Link
                href={`/discover/${person.id}`}
                className="hover:bg-background/60 -mx-2 flex min-h-12 items-center gap-3 rounded-2xl px-2 py-1">
                <Avatar
                  name={person.display_name}
                  seed={person.id}
                  size="sm"
                  photoUrl={
                    person.primary_photo_path
                      ? photoUrls?.get(person.primary_photo_path)
                      : undefined
                  }
                />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-semibold">
                    {tCommon('nameAge', { name: person.display_name, age: person.age })}
                  </span>
                  <span className="text-muted truncate text-xs">
                    {formatDistanceBucket(tDiscovery, person.distance_bucket_km)}
                  </span>
                </span>
                <Sparkles aria-hidden className="text-accent size-4 shrink-0" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/** Rýchly režim: Inkognito (Prémium, server overí triggerom) a bezplatné skrytie online stavu. */
function ModeCard() {
  const t = useTranslations('discovery.aside');
  const tProfile = useTranslations('profile');
  const queryClient = useQueryClient();
  const profile = useMyProfile();
  const premium = usePremium();
  const [pending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);
  const isPremium = premium.data === true;

  const update = (patch: { is_incognito?: boolean; hide_online?: boolean }) =>
    startTransition(async () => {
      const result = await updateMyProfile(patch);
      setFailed(!result.ok);
      await queryClient.invalidateQueries({ queryKey: profileKeys.mine });
    });

  if (!profile.data) return null;

  return (
    <Card title={t('modeTitle')}>
      <div className="flex flex-col divide-y divide-black/5 dark:divide-white/10">
        <Switch
          label={tProfile('incognito')}
          badge={tProfile('premiumBadge')}
          description={isPremium ? t('incognitoOn') : tProfile('premiumRequired')}
          checked={profile.data.is_incognito}
          disabled={pending || !isPremium}
          onChange={(is_incognito) => update({ is_incognito })}
        />
        <Switch
          label={tProfile('hideOnline')}
          checked={profile.data.hide_online}
          disabled={pending}
          onChange={(hide_online) => update({ hide_online })}
        />
      </div>
      {failed ? (
        <p role="alert" className="text-xs text-red-600">
          {t('modeFailed')}
        </p>
      ) : null}
      <Link href="/profile?tab=nastavenia" className="text-accent text-xs font-semibold">
        {t('allSettings')}
      </Link>
    </Card>
  );
}

/** Pravý panel Okolia na širokom desktope (od xl); na mobile a tablete skrytý. */
export function DiscoverAside({
  newcomers,
  photoUrls,
}: {
  newcomers: readonly NearbyPerson[];
  photoUrls: ReadonlyMap<string, string> | undefined;
}) {
  return (
    <aside className="hidden xl:block">
      <div className="sticky top-6 flex flex-col gap-4">
        <ActivityCard />
        <NewcomersCard people={newcomers} photoUrls={photoUrls} />
        <ModeCard />
      </div>
    </aside>
  );
}
