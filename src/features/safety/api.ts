'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';

import { blockUser, reportUser } from '@/features/safety/actions';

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
