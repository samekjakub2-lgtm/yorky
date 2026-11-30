'use client';

import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';

import { recordProfileView } from '@/features/profile-views/actions';
import { createClient } from '@/lib/supabase/client';

export const profileViewsKeys = {
  all: ['profile-views'] as const,
  summary: ['profile-views', 'summary'] as const,
  list: ['profile-views', 'list'] as const,
};

/** Počet rôznych návštevníkov za 7 dní – pre každého, bez ID a mien. */
export function useProfileViewsSummary() {
  return useQuery({
    queryKey: profileViewsKeys.summary,
    queryFn: async () => {
      const { data, error } = await createClient().rpc('profile_views_summary');
      if (error) throw error;
      return data[0]?.viewer_count ?? 0;
    },
  });
}

/** Zoznam návštevníkov – iba s Prémiom (server bez prémia vráti 42501, nič iné). */
export function useProfileViews(isPremium: boolean) {
  return useQuery({
    queryKey: profileViewsKeys.list,
    enabled: isPremium,
    queryFn: async () => {
      const { data, error } = await createClient().rpc('list_profile_views');
      if (error) throw error;
      return data;
    },
  });
}

/** Raz za otvorenie detailu zaznamená návštevu (deduplikáciu a inkognito rieši server). */
export function useRecordProfileView(userId: string, enabled: boolean) {
  const recorded = useRef<string | null>(null);
  useEffect(() => {
    if (!enabled || recorded.current === userId) return;
    recorded.current = userId;
    void recordProfileView(userId);
  }, [userId, enabled]);
}
