'use client';

import { useQuery } from '@tanstack/react-query';

import { premiumKeys } from '@/features/premium/api';
import { createClient } from '@/lib/supabase/client';

/**
 * Stav prémia podľa servera – RPC my_premium_status volá private.has_premium
 * (Stripe ALEBO ručné prémium od admina). UI sa podľa neho riadi; prémiové funkcie
 * server vynucuje sám.
 */
export function usePremium() {
  return useQuery({
    queryKey: premiumKeys.status,
    queryFn: async () => {
      const { data, error } = await createClient().rpc('my_premium_status');
      if (error) throw error;
      return data === true;
    },
  });
}
