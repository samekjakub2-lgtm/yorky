'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { blockUser, reportUser, unblockUser } from '@/features/safety/actions';
import { createClient } from '@/lib/supabase/client';

export type ReportReason =
  | 'fake_profile'
  | 'harassment'
  | 'spam'
  | 'underage'
  | 'inappropriate_content'
  | 'illegal_content'
  | 'other';

export const REPORT_REASONS: readonly ReportReason[] = [
  'fake_profile',
  'harassment',
  'spam',
  'underage',
  'inappropriate_content',
  'illegal_content',
  'other',
];

/** Zablokuje používateľa; po bloku sa zmenia okolie, lajky aj chat – načítaj všetko znova. */
export function useBlockUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (userId: string) => {
      const result = await blockUser(userId);
      if (!result.ok) throw new Error(result.error);
    },
    onSuccess: () => queryClient.invalidateQueries(),
  });
}

/** Koho som zablokoval (iba meno a dátum) – cez RPC, profily zablokovaných sa inak nedajú čítať. */
export function useBlockedUsers() {
  return useQuery({
    queryKey: ['safety', 'blocked'],
    queryFn: async () => {
      const { data, error } = await createClient().rpc('list_blocked_users');
      if (error) throw error;
      return data;
    },
  });
}

/** Odblokuje; človek sa vráti do okolia aj chatu – načítaj všetko znova. */
export function useUnblockUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (userId: string) => {
      const result = await unblockUser(userId);
      if (!result.ok) throw new Error(result.error);
    },
    onSuccess: () => queryClient.invalidateQueries(),
  });
}

export function useReportUser() {
  return useMutation({
    mutationFn: async (input: {
      reportedId: string;
      reason: ReportReason;
      storyId?: string;
      albumId?: string;
    }) => {
      const result = await reportUser(input);
      if (!result.ok) throw new Error(result.error);
    },
  });
}
