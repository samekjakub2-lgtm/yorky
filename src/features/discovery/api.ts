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
    onSuccess: () => queryClient.invalidateQueries({ queryKey: discoveryKeys.nearby }),
  });
}
