'use client';

import { useLocale, useTranslations } from 'next-intl';

import {
  type AttributeCatalog,
  labelFor,
  optionLabel,
  visibleKeys,
} from '@/features/profile/attribute-catalog';
import { useAttributeCatalog } from '@/features/profile/attribute-catalog-context';
import type { AttributeKind } from '@/features/profile/attributes';

function optionsOf(catalog: AttributeCatalog, kind: AttributeKind, locale: string) {
  return catalog[kind].map((item) => ({ value: item.key, label: optionLabel(item, locale) }));
}

/**
 * Preložené názvy a voľby „O mne v skratke“ z katalógu v DB. Neznáma alebo skrytá voľba
 * vráti null – nezobrazí sa.
 */
export function useAttributeLabels() {
  const t = useTranslations('attributes');
  const locale = useLocale();
  const catalog = useAttributeCatalog();
  return {
    role: (value: string | null | undefined) => labelFor(catalog, 'role', value, locale),
    orientation: (value: string | null | undefined) =>
      labelFor(catalog, 'orientation', value, locale),
    lookingFor: (value: string | null | undefined) =>
      labelFor(catalog, 'looking_for', value, locale),
    /** Iba zobraziteľné položky „Čo hľadám“, v poradí z admin panela. */
    visibleLookingFor: (values: readonly string[] | null | undefined) =>
      visibleKeys(catalog, 'looking_for', values),
    /** Názvy zobraziteľných položiek „Čo hľadám“, v poradí z admin panela. */
    lookingForLabels: (values: readonly string[] | null | undefined) =>
      catalog.looking_for
        .filter((item) => values?.includes(item.key))
        .map((item) => optionLabel(item, locale)),
    roleOptions: optionsOf(catalog, 'role', locale),
    orientationOptions: optionsOf(catalog, 'orientation', locale),
    lookingForOptions: optionsOf(catalog, 'looking_for', locale),
    notSpecified: t('notSpecified'),
    online: t('online'),
  };
}
