'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { updateMyLocation } from '@/features/discovery/actions';
import { type DiscoveryFilters, toDiscoverArgs } from '@/features/discovery/filters';
import { getCoarsePosition } from '@/lib/platform/geolocation';
import { createClient } from '@/lib/supabase/client';
import { withTimeout } from '@/lib/with-timeout';

/** Limit pre jednu požiadavku na server – potom chybový stav s „Skúsiť znova“. */
export const REQUEST_TIMEOUT_MS = 15_000;

/**
 * Kedy naposledy prešla synchronizácia polohy (iba čas, nikdy súradnice; iba v pamäti).
 * Okolie aj Karty volajú synchronizáciu pri každom otvorení a server ju povolí 6× za 10 minút
 * – bez tejto pamäte prepínanie medzi obrazovkami narazilo na limit a ostalo „Načítavam…“.
 */
let lastLocationSyncAt = 0;
const LOCATION_FRESH_MS = 3 * 60_000;

export const discoveryKeys = {
  nearby: ['discovery', 'nearby'] as const,
  /** Pod `nearby`, aby ich obnovila tá istá invalidácia (poloha, zmena profilu). */
  farther: (filters: DiscoveryFilters) => ['discovery', 'nearby', 'farther', filters] as const,
  hasLocation: ['discovery', 'has-location'] as const,
  nearbyFiltered: (filters: DiscoveryFilters) => ['discovery', 'nearby', filters] as const,
};

/** Ľudia v okolí; filtre vyhodnocuje server (RPC discover_nearby). */
export function useNearbyProfiles(enabled: boolean, filters: DiscoveryFilters) {
  return useQuery({
    queryKey: discoveryKeys.nearbyFiltered(filters),
    enabled,
    queryFn: async () => {
      const { data, error } = await withTimeout(
        createClient().rpc('discover_nearby', { p_limit: 60, ...toDiscoverArgs(filters) }),
        REQUEST_TIMEOUT_MS,
      );
      if (error) throw error;
      return data;
    },
    staleTime: 60_000, // server má rate limit – nefetchuj zbytočne
    retry: 1, // pri chybe radšej rýchlo ukáž „Skúsiť znova“ než dlho „Načítavam…“
  });
}

/**
 * Ľudia ďalej ako 100 km (SK/CZ) s rovnakými filtrami. O tom, či ich je v okolí tak málo, že sa
 * majú ukázať, rozhoduje server (RPC discover_farther) – inak vráti prázdny zoznam.
 */
export function useFartherProfiles(enabled: boolean, filters: DiscoveryFilters) {
  return useQuery({
    queryKey: discoveryKeys.farther(filters),
    enabled,
    queryFn: async () => {
      const { data, error } = await withTimeout(
        createClient().rpc('discover_farther', toDiscoverArgs(filters)),
        REQUEST_TIMEOUT_MS,
      );
      if (error) throw error;
      return data;
    },
    staleTime: 60_000,
    retry: 1,
  });
}

/** Je moja poloha uložená? (Iba áno/nie, nikdy súradnice.) */
export function useHasMyLocation() {
  return useQuery({
    queryKey: discoveryKeys.hasLocation,
    queryFn: async () => {
      const { data, error } = await createClient().rpc('has_my_location');
      if (error) throw error;
      return data;
    },
  });
}

export function useSyncLocation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      if (Date.now() - lastLocationSyncAt < LOCATION_FRESH_MS) return;
      const position = await getCoarsePosition();
      const result = await withTimeout(updateMyLocation(position), REQUEST_TIMEOUT_MS);
      // Limit = poloha bola uložená pred chvíľou, server ju má – pokračuj s ňou.
      if (!result.ok && result.error !== 'rate_limited') throw new Error(result.error);
      lastLocationSyncAt = Date.now();
    },
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: discoveryKeys.nearby }),
        queryClient.invalidateQueries({ queryKey: discoveryKeys.hasLocation }),
      ]),
  });
}
