'use client';

import { createContext, type ReactNode, useContext, useMemo, useState } from 'react';

import { type DiscoveryFilters, EMPTY_FILTERS } from '@/features/discovery/filters';

type FiltersContextValue = {
  filters: DiscoveryFilters;
  setFilters: (filters: DiscoveryFilters) => void;
};

const FiltersContext = createContext<FiltersContextValue | null>(null);

/**
 * Spoločné filtre Okolia a Kariet. Iba v pamäti (nie v URL ani localStorage) – mohli by
 * na zariadení prezradiť preferencie; po zatvorení appky sa zabudnú.
 */
export function DiscoveryFiltersProvider({ children }: { children: ReactNode }) {
  const [filters, setFilters] = useState<DiscoveryFilters>(EMPTY_FILTERS);
  const value = useMemo(() => ({ filters, setFilters }), [filters]);
  return <FiltersContext.Provider value={value}>{children}</FiltersContext.Provider>;
}

export function useDiscoveryFilters(): FiltersContextValue {
  const value = useContext(FiltersContext);
  if (!value) throw new Error('useDiscoveryFilters outside DiscoveryFiltersProvider');
  return value;
}
