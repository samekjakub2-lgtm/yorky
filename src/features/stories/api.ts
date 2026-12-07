'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { REQUEST_TIMEOUT_MS } from '@/features/discovery/api';
import { createStory, deleteMyStory } from '@/features/stories/actions';
import { groupStories } from '@/features/stories/group';
import { type CreateStoryInput, STORIES_BUCKET } from '@/features/stories/schemas';
import { stripMetadataAndResize } from '@/lib/platform/images';
import { createClient } from '@/lib/supabase/client';
import { withTimeout } from '@/lib/with-timeout';

/** Podpísané URL fotiek príbehov žijú iba 60 s – načítajú sa až pri otvorení príbehu. */
const STORY_URL_TTL_SECONDS = 60;
const STORY_URL_STALE_MS = 40_000;

export const storiesKeys = {
  all: ['stories'] as const,
  nearby: ['stories', 'nearby'] as const,
  mine: ['stories', 'mine'] as const,
  url: (path: string) => ['stories', 'url', path] as const,
  viewers: (storyId: string) => ['stories', 'viewers', storyId] as const,
};

/** Príbehy ľudí z Okolia (+ moje), zoskupené podľa autora. Publikum určuje server. */
export function useNearbyStories(enabled: boolean) {
  return useQuery({
    queryKey: storiesKeys.nearby,
    enabled,
    queryFn: async () => {
      const { data, error } = await withTimeout(
        createClient().rpc('nearby_stories'),
        REQUEST_TIMEOUT_MS,
      );
      if (error) throw error;
      return groupStories(data);
    },
    staleTime: 60_000,
    retry: 1,
  });
}

/** Moje aktívne príbehy s počtom zobrazení (bez mien divákov). */
export function useMyStories() {
  return useQuery({
    queryKey: storiesKeys.mine,
    queryFn: async () => {
      const { data, error } = await withTimeout(
        createClient().rpc('my_stories'),
        REQUEST_TIMEOUT_MS,
      );
      if (error) throw error;
      return data;
    },
    staleTime: 30_000,
  });
}

/** Kto si pozrel môj príbeh (iba autor; bez inkognito, blokovaných a zabanovaných divákov). */
export function useStoryViewers(storyId: string | null) {
  return useQuery({
    queryKey: storiesKeys.viewers(storyId ?? ''),
    enabled: !!storyId,
    staleTime: 30_000,
    retry: 1,
    queryFn: async () => {
      const { data, error } = await withTimeout(
        createClient().rpc('story_viewers', { p_story_id: storyId ?? '' }),
        REQUEST_TIMEOUT_MS,
      );
      if (error) throw error;
      return data;
    },
  });
}

/** Podpísané URL jednej fotky príbehu (60 s); necachuje ju service worker. */
export function useStoryPhotoUrl(path: string | null) {
  return useQuery({
    queryKey: storiesKeys.url(path ?? ''),
    enabled: !!path,
    staleTime: STORY_URL_STALE_MS,
    gcTime: STORY_URL_STALE_MS,
    retry: 1,
    queryFn: async () => {
      const { data, error } = await withTimeout(
        createClient()
          .storage.from(STORIES_BUCKET)
          .createSignedUrl(path ?? '', STORY_URL_TTL_SECONDS),
        REQUEST_TIMEOUT_MS,
      );
      if (error) throw error;
      return data.signedUrl;
    },
  });
}

/**
 * Prekóduje fotku (bez EXIF/GPS, max. 1600 px), nahrá ju do vlastného priečinka a zapíše
 * príbeh cez Server Action. Pri chybe súbor uprace. Chyba = kód (`incognito`, `too_many`, …).
 */
export function useCreateStory(userId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ file, caption }: { file: Blob; caption: CreateStoryInput['caption'] }) => {
      if (!userId) throw new Error('not_authenticated');
      const supabase = createClient();
      let clean: Blob;
      try {
        clean = await stripMetadataAndResize(file);
      } catch {
        throw new Error('decode_failed');
      }
      const path = `${userId}/${crypto.randomUUID()}.jpg`;
      const { error: uploadError } = await withTimeout(
        supabase.storage
          .from(STORIES_BUCKET)
          .upload(path, clean, { contentType: 'image/jpeg', upsert: false }),
        30_000,
      );
      if (uploadError) throw new Error('upload_failed');

      const result = await createStory({ path, caption });
      if (!result.ok) {
        await supabase.storage.from(STORIES_BUCKET).remove([path]);
        throw new Error(result.error);
      }
      return result.data;
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: storiesKeys.all }),
  });
}

export function useDeleteStory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (storyId: string) => {
      const result = await deleteMyStory(storyId);
      if (!result.ok) throw new Error(result.error);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: storiesKeys.all }),
  });
}

/**
 * Označí príbeh ako pozretý (server ignoruje vlastné a inkognito). Lokálne hneď prepne
 * „seen“, aby kruh zošedol bez ďalšej požiadavky na server.
 */
export function useMarkStoryViewed() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (storyId: string) => {
      const { error } = await createClient().rpc('mark_story_viewed', { p_story_id: storyId });
      if (error) throw error;
    },
    onMutate: (storyId) => {
      queryClient.setQueryData<ReturnType<typeof groupStories>>(storiesKeys.nearby, (authors) =>
        authors?.map((author) => {
          if (!author.stories.some((s) => s.id === storyId)) return author;
          const stories = author.stories.map((s) => (s.id === storyId ? { ...s, seen: true } : s));
          return { ...author, stories, allSeen: stories.every((s) => s.seen) };
        }),
      );
    },
  });
}
