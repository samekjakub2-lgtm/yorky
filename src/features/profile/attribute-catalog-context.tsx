'use client';

import { useQuery } from '@tanstack/react-query';
import { createContext, type ReactNode, useContext } from 'react';

import {
  ATTRIBUTE_CATALOG_COLUMNS,
  type AttributeCatalog,
  buildCatalog,
  EMPTY_CATALOG,
} from '@/features/profile/attribute-catalog';
import { createClient } from '@/lib/supabase/client';

/** Zmenu v admin paneli uvidia ľudia najneskôr o 5 minút (a pri návrate do appky). */
const CATALOG_STALE_MS = 5 * 60_000;

export const attributeCatalogKey = ['profile', 'attribute-catalog'] as const;

const InitialCatalogContext = createContext<AttributeCatalog | null>(null);

/** Katalóg načítaný na serveri v (app)/layout.tsx – prvé vykreslenie bez čakania. */
export function AttributeCatalogProvider({
  catalog,
  children,
}: {
  catalog: AttributeCatalog;
  children: ReactNode;
}) {
  return (
    <InitialCatalogContext.Provider value={catalog}>{children}</InitialCatalogContext.Provider>
  );
}

/** Aktívne voľby „O mne v skratke“ (čítanie cez RLS, iba aktívne riadky). */
export function useAttributeCatalog(): AttributeCatalog {
  const initial = useContext(InitialCatalogContext);
  const query = useQuery({
    queryKey: attributeCatalogKey,
    queryFn: async () => {
      const { data, error } = await createClient()
        .from('profile_attribute_options')
        .select(ATTRIBUTE_CATALOG_COLUMNS);
      if (error) throw error;
      return buildCatalog(data);
    },
    enabled: initial !== null,
    // Čas načítania = prvé vykreslenie; potom sa obnoví po 5 min alebo pri návrate do appky.
    initialData: initial ?? undefined,
    staleTime: CATALOG_STALE_MS,
    refetchOnWindowFocus: true,
  });
  return query.data ?? EMPTY_CATALOG;
}
