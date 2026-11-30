'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { profileKeys } from '@/features/profile/api';
import { sendTap } from '@/features/taps/actions';
import type { TapType } from '@/features/taps/schemas';
import { createClient } from '@/lib/supabase/client';

export const tapsKeys = {
  all: ['taps'] as const,
  received: ['taps', 'received'] as const,
};

/** Prijaté žmurknutia za 30 dní (posledné od každého) – cez RPC, mená iba odtiaľ. */
export function useReceivedTaps(enabled = true) {
  return useQuery({
    queryKey: tapsKeys.received,
    enabled,
    queryFn: async () => {
      const { data, error } = await createClient().rpc('list_taps');
      if (error) throw error;
      return data;
    },
  });
}

/** Pošle žmurknutie; výsledok 'sent' | 'cooldown'. */
export function useSendTap() {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: async (input: { userId: string; type: TapType }) => {
      const result = await sendTap(input);
      if (!result.ok) throw new Error(result.error);
      return result.data;
    },
    onSuccess: (_result, input) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: tapsKeys.all }),
        queryClient.invalidateQueries({ queryKey: profileKeys.detail(input.userId) }),
        queryClient.invalidateQueries({ queryKey: ['profile-views'] }),
      ]),
  });
  return {
    send: mutation.mutateAsync,
    isPending: (userId: string) => mutation.isPending && mutation.variables?.userId === userId,
  };
}
