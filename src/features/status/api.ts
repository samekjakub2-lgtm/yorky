'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNow } from 'next-intl';

import { profileKeys, useMyProfile } from '@/features/profile/api';
import { clearMyStatus, setMyStatus } from '@/features/status/actions';
import {
  parseStatusPreset,
  type SetStatusInput,
  type StatusPreset,
} from '@/features/status/schemas';

export type MyStatus = {
  preset: StatusPreset | null;
  text: string | null;
  expiresAt: Date;
};

/** Môj aktívny status (z vlastného riadku profilu); vypršaný = null. */
export function useMyStatus(): MyStatus | null {
  const profile = useMyProfile();
  // Prekresľuje sa raz za minútu, aby vypršaný status zmizol aj bez nového načítania.
  const now = useNow({ updateInterval: 60_000 });
  const row = profile.data;
  if (!row?.status_expires_at) return null;
  const expiresAt = new Date(row.status_expires_at);
  if (expiresAt.getTime() <= now.getTime()) return null;
  return { preset: parseStatusPreset(row.status_preset), text: row.status_text, expiresAt };
}

export function useSetMyStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: SetStatusInput) => {
      const result = await setMyStatus(input);
      if (!result.ok) throw new Error(result.error);
      return result.data;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: profileKeys.mine }),
  });
}

export function useClearMyStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const result = await clearMyStatus();
      if (!result.ok) throw new Error(result.error);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: profileKeys.mine }),
  });
}
