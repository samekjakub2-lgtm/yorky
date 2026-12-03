'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { markPremiumNoticeSeen } from '@/features/premium/actions';
import { createClient } from '@/lib/supabase/client';

export const premiumKeys = {
  status: ['premium'] as const,
  details: ['premium', 'details'] as const,
};

export type PremiumSource = 'stripe' | 'manual';

export type PremiumDetails = {
  isPremium: boolean;
  source: PremiumSource | null;
  /** Koniec prémia; null pri Stripe predplatnom bez známeho konca. */
  expiresAt: string | null;
  /** Správa od admina pri ručnom udelení. */
  adminMessage: string | null;
  /** Upozornenie na udelené prémium ešte nebolo zavreté. */
  noticeUnseen: boolean;
};

const NONE: PremiumDetails = {
  isPremium: false,
  source: null,
  expiresAt: null,
  adminMessage: null,
  noticeUnseen: false,
};

/** Podrobnosti o vlastnom prémiu (RPC my_premium_details – iba o volajúcom). */
export function usePremiumDetails() {
  return useQuery({
    queryKey: premiumKeys.details,
    queryFn: async (): Promise<PremiumDetails> => {
      const { data, error } = await createClient().rpc('my_premium_details');
      if (error) throw error;
      const row = data[0];
      if (!row) return NONE;
      return {
        isPremium: row.is_premium === true,
        source: row.source === 'stripe' || row.source === 'manual' ? row.source : null,
        expiresAt: row.expires_at ?? null,
        adminMessage: row.admin_message ?? null,
        noticeUnseen: row.notice_unseen === true,
      };
    },
  });
}

export function useMarkPremiumNoticeSeen() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const result = await markPremiumNoticeSeen();
      if (!result.ok) throw new Error(result.error);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: premiumKeys.details }),
  });
}
