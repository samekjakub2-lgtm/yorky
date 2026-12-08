import { z } from '@/lib/zod';

import {
  LookingForListSchema,
  MAX_OPTIONS_PER_ATTRIBUTE,
  RoleSchema,
} from '@/features/profile/attributes';

export const FILTER_AGE_MIN = 18;
export const FILTER_AGE_MAX = 99;

const AgeSchema = z.number().int().min(FILTER_AGE_MIN).max(FILTER_AGE_MAX).nullable();

/** Filtre v Okolí. Vyhodnocuje ich server (RPC discover_nearby), klient ich iba posiela. */
export const DiscoveryFiltersSchema = z
  .object({
    ageMin: AgeSchema,
    ageMax: AgeSchema,
    roles: z
      .array(RoleSchema)
      .max(MAX_OPTIONS_PER_ATTRIBUTE)
      .transform((values) => [...new Set(values)]),
    lookingFor: LookingForListSchema,
    withPhoto: z.boolean(),
    onlineOnly: z.boolean(),
  })
  .refine((f) => f.ageMin === null || f.ageMax === null || f.ageMin <= f.ageMax, {
    message: 'age_range',
  });

export type DiscoveryFilters = z.output<typeof DiscoveryFiltersSchema>;

export const EMPTY_FILTERS: DiscoveryFilters = {
  ageMin: null,
  ageMax: null,
  roles: [],
  lookingFor: [],
  withPhoto: false,
  onlineOnly: false,
};

/** Počet aktívnych filtrov (vek od–do počítame ako jeden). */
export function countActiveFilters(filters: DiscoveryFilters): number {
  return (
    (filters.ageMin !== null || filters.ageMax !== null ? 1 : 0) +
    (filters.roles.length > 0 ? 1 : 0) +
    (filters.lookingFor.length > 0 ? 1 : 0) +
    (filters.withPhoto ? 1 : 0) +
    (filters.onlineOnly ? 1 : 0)
  );
}

/** Parametre RPC discover_nearby; vypnuté filtre sa neposielajú. */
export function toDiscoverArgs(filters: DiscoveryFilters) {
  return {
    ...(filters.ageMin !== null ? { p_age_min: filters.ageMin } : {}),
    ...(filters.ageMax !== null ? { p_age_max: filters.ageMax } : {}),
    ...(filters.roles.length > 0 ? { p_roles: filters.roles } : {}),
    ...(filters.lookingFor.length > 0 ? { p_looking_for: filters.lookingFor } : {}),
    ...(filters.withPhoto ? { p_with_photo: true } : {}),
    ...(filters.onlineOnly ? { p_online_only: true } : {}),
  };
}
