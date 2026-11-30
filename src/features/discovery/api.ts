'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { updateMyLocation } from '@/features/discovery/actions';
import { type DiscoveryFilters, toDiscoverArgs } from '@/features/discovery/filters';
import { getCoarsePosition } from '@/lib/platform/geolocation';
import { createClient } from '@/lib/supabase/client';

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
      const { data, error } = await createClient().rpc('discover_nearby', {
        p_limit: 60,
        ...toDiscoverArgs(filters),
      });
      if (error) throw error;
      return data;
    },
    staleTime: 60_000, // server má rate limit – nefetchuj zbytočne
  });
}

export function useSyncLocation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const result = await updateMyLocation(await getCoarsePosition());
      if (!result.ok) throw new Error(result.error);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: discoveryKeys.nearby }),
  });
}
