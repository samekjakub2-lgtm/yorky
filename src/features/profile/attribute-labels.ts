'use client';

import { useTranslations } from 'next-intl';

import {
  LOOKING_FOR,
  type LookingFor,
  type Orientation,
  ORIENTATIONS,
  type Role,
  ROLES,
} from '@/features/profile/attributes';

/** Preložené názvy a voľby pre atribúty profilu (rola, orientácia, čo hľadám). */
export function useAttributeLabels() {
  const t = useTranslations('attributes');
  return {
    role: (value: Role) => t(`role.${value}`),
    roleShort: (value: Role) => t(`roleShort.${value}`),
    orientation: (value: Orientation) => t(`orientation.${value}`),
    lookingFor: (value: LookingFor) => t(`lookingFor.${value}`),
    roleOptions: ROLES.map((value) => ({ value, label: t(`role.${value}`) })),
    orientationOptions: ORIENTATIONS.map((value) => ({ value, label: t(`orientation.${value}`) })),
    lookingForOptions: LOOKING_FOR.map((value) => ({ value, label: t(`lookingFor.${value}`) })),
    notSpecified: t('notSpecified'),
    online: t('online'),
  };
}
