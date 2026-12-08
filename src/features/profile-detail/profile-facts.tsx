'use client';

import { MapPin, MessageCircleMore, Ruler, RulerDimensionLine, Weight } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { type ReactNode, useId, useState } from 'react';

import { OnlineDot } from '@/components/chip';
import { VerifiedBadge } from '@/components/verified-badge';
import { formatDistanceBucket } from '@/features/discovery/distance';
import type { PublicProfile } from '@/features/profile/api';
import { useAttributeLabels } from '@/features/profile/attribute-labels';
import { useStatusLabel } from '@/features/status/status-label';

/**
 * Hlavička detailu: meno, vek, odznak Overený, online, pásmo vzdialenosti, telesné údaje
 * ako drobné štítky a status. `menu` = kontextové menu (•••) v pravom hornom rohu.
 */
export function ProfileFacts({
  person,
  menu,
  headingLevel = 1,
}: {
  person: PublicProfile;
  menu?: ReactNode;
  headingLevel?: 1 | 2;
}) {
  const t = useTranslations('discovery');
  const tProfile = useTranslations('discovery.profile');
  const tCommon = useTranslations('common');
  const labels = useAttributeLabels();
  const statusLabel = useStatusLabel();
  const infoId = useId();
  const [showVerifiedInfo, setShowVerifiedInfo] = useState(false);
  const status = statusLabel(person.status_preset, person.status_text);
  const Heading = headingLevel === 1 ? 'h1' : 'h2';

  const body = [
    person.height_cm
      ? { key: 'height', icon: Ruler, text: tProfile('height', { cm: person.height_cm }) }
      : null,
    person.weight_kg
      ? { key: 'weight', icon: Weight, text: tProfile('weight', { kg: person.weight_kg }) }
      : null,
    person.penis_length_cm
      ? {
          key: 'length',
          icon: RulerDimensionLine,
          text: tProfile('penisLength', { cm: person.penis_length_cm }),
        }
      : null,
  ].filter((item) => item !== null);

  return (
    <section className="bg-surface flex flex-col gap-3 rounded-3xl p-4">
      <div className="flex items-start gap-2">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex items-center gap-1">
            <Heading className="text-[1.75rem] leading-tight font-extrabold tracking-tight break-words">
              {tCommon('nameAge', { name: person.display_name, age: person.age })}
            </Heading>
            {person.is_verified ? (
              <button
                type="button"
                onClick={() => setShowVerifiedInfo((v) => !v)}
                aria-expanded={showVerifiedInfo}
                aria-controls={infoId}
                className="flex size-11 shrink-0 items-center justify-center">
                <VerifiedBadge label={t('verified')} />
              </button>
            ) : null}
          </div>
          <p className="text-muted flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            {person.is_online ? (
              <span className="text-foreground flex items-center gap-1.5 font-semibold">
                <OnlineDot className="ring-0" />
                {labels.online}
              </span>
            ) : null}
            <span className="flex items-center gap-1">
              <MapPin aria-hidden className="size-4" />
              {formatDistanceBucket(t, person.distance_bucket_km)}
            </span>
          </p>
        </div>
        {menu}
      </div>

      {person.is_verified && showVerifiedInfo ? (
        <p id={infoId} className="bg-background rounded-xl px-3 py-2 text-sm">
          {t('verifiedInfo')}
        </p>
      ) : null}

      {body.length > 0 ? (
        <ul className="flex flex-wrap gap-1.5">
          {body.map(({ key, icon: Icon, text }) => (
            <li
              key={key}
              className="bg-background flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold">
              <Icon aria-hidden className="text-accent size-4" />
              {text}
            </li>
          ))}
        </ul>
      ) : null}

      {status ? (
        <p className="bg-accent-soft text-accent flex items-start gap-2 self-start rounded-2xl px-3 py-2 text-sm font-semibold">
          <MessageCircleMore aria-hidden className="mt-0.5 size-4 shrink-0" />
          <span className="sr-only">{tProfile('statusLabel')}</span>
          <span className="break-words">{status}</span>
        </p>
      ) : null}
    </section>
  );
}
