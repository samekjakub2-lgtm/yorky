'use client';

import { Sparkles } from 'lucide-react';
import { useTranslations } from 'next-intl';

import type { PublicProfile } from '@/features/profile/api';
import { useAttributeLabels } from '@/features/profile/attribute-labels';
import {
  type LookingFor,
  parseLookingFor,
  parseOrientation,
  parseRole,
} from '@/features/profile/attributes';
import { sharedLookingFor } from '@/features/profile-detail/shared-tags';

/**
 * Rola, orientácia a „Čo hľadám“. Spoločné položky „Čo hľadám“ so mnou majú
 * koralovo-broskyňový okraj (a text pre čítačky). `myLookingFor` = null → bez porovnania.
 */
export function ProfileTags({
  person,
  myLookingFor,
}: {
  person: PublicProfile;
  myLookingFor: readonly string[] | null;
}) {
  const t = useTranslations('profileDetail');
  const labels = useAttributeLabels();
  const role = parseRole(person.role);
  const orientation = parseOrientation(person.orientation);
  const lookingFor = parseLookingFor(person.looking_for);
  const shared = myLookingFor
    ? sharedLookingFor(myLookingFor, person.looking_for)
    : new Set<LookingFor>();
  const basics = [
    ...(role ? [labels.role(role)] : []),
    ...(orientation ? [labels.orientation(orientation)] : []),
  ];

  if (basics.length === 0 && lookingFor.length === 0) return null;

  return (
    <section className="bg-surface flex flex-col gap-3 rounded-3xl p-4">
      {basics.length > 0 ? (
        <ul className="flex flex-wrap gap-1.5">
          {basics.map((label) => (
            <li
              key={label}
              className="bg-background rounded-full px-3 py-1.5 text-sm font-semibold">
              {label}
            </li>
          ))}
        </ul>
      ) : null}
      {lookingFor.length > 0 ? (
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold">{t('lookingFor')}</h2>
            {shared.size > 0 ? (
              <p className="text-accent flex items-center gap-1 text-xs font-semibold">
                <Sparkles aria-hidden className="size-3.5" />
                {t('sharedCount', { count: shared.size })}
              </p>
            ) : null}
          </div>
          <ul className="flex flex-wrap gap-1.5">
            {lookingFor.map((value) => {
              const isShared = shared.has(value);
              return (
                <li
                  key={value}
                  className={`rounded-full px-3 py-1.5 text-sm font-semibold ${
                    isShared
                      ? 'bg-accent-soft ring-accent-2 ring-2'
                      : 'bg-background ring-1 ring-transparent'
                  }`}>
                  {labels.lookingFor(value)}
                  {isShared ? <span className="sr-only"> ({t('sharedTag')})</span> : null}
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
