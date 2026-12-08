import { describe, expect, it } from 'vitest';

import {
  countActiveFilters,
  DiscoveryFiltersSchema,
  EMPTY_FILTERS,
  toDiscoverArgs,
} from '@/features/discovery/filters';

describe('DiscoveryFiltersSchema', () => {
  it('prijme prázdne filtre', () => {
    expect(DiscoveryFiltersSchema.parse(EMPTY_FILTERS)).toEqual(EMPTY_FILTERS);
  });

  it('odmietne vek mimo 18–99 a rozsah od > do', () => {
    expect(DiscoveryFiltersSchema.safeParse({ ...EMPTY_FILTERS, ageMin: 17 }).success).toBe(false);
    expect(DiscoveryFiltersSchema.safeParse({ ...EMPTY_FILTERS, ageMax: 100 }).success).toBe(false);
    expect(
      DiscoveryFiltersSchema.safeParse({ ...EMPTY_FILTERS, ageMin: 40, ageMax: 30 }).success,
    ).toBe(false);
  });

  it('odmietne rolu mimo formátu kľúča a deduplikuje výber (platnosť voľby overí DB)', () => {
    expect(DiscoveryFiltersSchema.safeParse({ ...EMPTY_FILTERS, roles: ['X y'] }).success).toBe(
      false,
    );
    expect(
      DiscoveryFiltersSchema.parse({ ...EMPTY_FILTERS, roles: ['scat', 'top', 'scat'] }).roles,
    ).toEqual(['scat', 'top']);
  });
});

describe('toDiscoverArgs', () => {
  it('vypnuté filtre neposiela', () => {
    expect(toDiscoverArgs(EMPTY_FILTERS)).toEqual({});
  });

  it('zapnuté filtre preloží na parametre RPC', () => {
    expect(
      toDiscoverArgs({
        ageMin: 20,
        ageMax: 35,
        roles: ['versatile'],
        lookingFor: ['chat', 'friends'],
        withPhoto: true,
        onlineOnly: true,
      }),
    ).toEqual({
      p_age_min: 20,
      p_age_max: 35,
      p_roles: ['versatile'],
      p_looking_for: ['chat', 'friends'],
      p_with_photo: true,
      p_online_only: true,
    });
  });
});

describe('countActiveFilters', () => {
  it('vek od–do počíta ako jeden filter', () => {
    expect(countActiveFilters(EMPTY_FILTERS)).toBe(0);
    expect(countActiveFilters({ ...EMPTY_FILTERS, ageMin: 20, ageMax: 30, onlineOnly: true })).toBe(
      2,
    );
  });
});
