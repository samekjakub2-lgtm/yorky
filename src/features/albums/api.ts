'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import {
  addAlbumPhoto,
  type AlbumError,
  createAlbum,
  deleteAlbum,
  deleteAlbumPhoto,
  renameAlbum,
  revokeAlbumAccess,
  shareAlbum,
} from '@/features/albums/actions';
import {
  ALBUM_PHOTOS_BUCKET,
  ALBUM_URL_STALE_MS,
  ALBUM_URL_TTL_SECONDS,
  type AlbumCardStatus,
  albumPhotoPath,
  type ShareDuration,
} from '@/features/albums/schemas';
import { chatKeys } from '@/features/chat/api';
import { type ChatMessage, type MessagesData, upsertMessage } from '@/features/chat/messages-cache';
import { stripMetadataAndResize } from '@/lib/platform/images';
import { createClient } from '@/lib/supabase/client';

export const albumKeys = {
  all: ['albums'] as const,
  mine: ['albums', 'mine'] as const,
  grants: (albumId: string) => ['albums', 'grants', albumId] as const,
  signedUrls: (paths: readonly string[]) => ['albums', 'signed', ...paths] as const,
  shared: (messageId: string, version: string) => ['albums', 'shared', messageId, version] as const,
};

/** Chyba s kódom pre preklad v UI. */
export type AlbumMutationError = Error & { code: AlbumError | 'upload_failed' | 'decode_failed' };

function albumError(code: AlbumMutationError['code']): AlbumMutationError {
  return Object.assign(new Error(code), { code });
}

function unwrap<T>(result: { ok: true; data: T } | { ok: false; error: AlbumError }): T {
  if (!result.ok) throw albumError(result.error);
  return result.data;
}

export type MyAlbum = {
  id: string;
  title: string;
  created_at: string;
  photos: { id: string; storage_path: string; position: number }[];
};

/** Moje albumy (RLS: iba vlastné) od najstaršieho – rovnaké poradie ako limit na serveri. */
export function useMyAlbums() {
  return useQuery({
    queryKey: albumKeys.mine,
    queryFn: async (): Promise<MyAlbum[]> => {
      const { data, error } = await createClient()
        .from('private_albums')
        .select(
          'id, title, created_at, private_album_photos (id, storage_path, position, created_at)',
        )
        .order('created_at')
        .order('id');
      if (error) throw error;
      return data.map((album) => ({
        id: album.id,
        title: album.title,
        created_at: album.created_at,
        photos: [...album.private_album_photos]
          .sort(
            (a, b) =>
              a.position - b.position ||
              a.created_at.localeCompare(b.created_at) ||
              a.id.localeCompare(b.id),
          )
          .map(({ id, storage_path, position }) => ({ id, storage_path, position })),
      }));
    },
  });
}

/** Komu som dal prístup (iba aktívne granty) – mená iba cez RPC. */
export function useAlbumGrants(albumId: string) {
  return useQuery({
    queryKey: albumKeys.grants(albumId),
    queryFn: async () => {
      const { data, error } = await createClient().rpc('list_album_grants', {
        p_album_id: albumId,
      });
      if (error) throw error;
      return data;
    },
  });
}

/**
 * Podpísané URL fotiek albumu (60 s). Podpis povolí Storage politika iba vlastníkovi
 * alebo príjemcovi s aktívnym grantom. Iba v pamäti – nikdy v SW cache ani localStorage.
 */
export function useAlbumPhotoUrls(paths: readonly string[], enabled = true) {
  const unique = [...new Set(paths)].sort();
  return useQuery({
    queryKey: albumKeys.signedUrls(unique),
    enabled: enabled && unique.length > 0,
    staleTime: ALBUM_URL_STALE_MS,
    gcTime: ALBUM_URL_STALE_MS,
    queryFn: async () => {
      const { data, error } = await createClient()
        .storage.from(ALBUM_PHOTOS_BUCKET)
        .createSignedUrls(unique, ALBUM_URL_TTL_SECONDS);
      if (error) throw error;
      const map = new Map<string, string>();
      for (const item of data) {
        if (item.path && item.signedUrl) map.set(item.path, item.signedUrl);
      }
      return map;
    },
  });
}

function useInvalidateAlbums() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: albumKeys.all });
}

export function useCreateAlbum() {
  const invalidate = useInvalidateAlbums();
  return useMutation<string, AlbumMutationError, string>({
    mutationFn: async (title) => unwrap(await createAlbum(title)),
    onSettled: invalidate,
  });
}

export function useRenameAlbum(albumId: string) {
  const invalidate = useInvalidateAlbums();
  return useMutation<undefined, AlbumMutationError, string>({
    mutationFn: async (title) => unwrap(await renameAlbum({ albumId, title })),
    onSettled: invalidate,
  });
}

export function useDeleteAlbum() {
  const invalidate = useInvalidateAlbums();
  return useMutation<undefined, AlbumMutationError, string>({
    mutationFn: async (albumId) => unwrap(await deleteAlbum(albumId)),
    onSettled: invalidate,
  });
}

/**
 * Nahrá fotku do albumu: prekódovanie cez canvas (bez EXIF/GPS) → upload do privátneho
 * bucketu → riadok cez Server Action. Pri chybe sa nahraný súbor hneď zmaže.
 */
export function useUploadAlbumPhoto(userId: string, albumId: string) {
  const invalidate = useInvalidateAlbums();
  return useMutation<undefined, AlbumMutationError, File>({
    mutationFn: async (file) => {
      let clean: Blob;
      try {
        clean = await stripMetadataAndResize(file);
      } catch (e) {
        throw albumError(
          e instanceof Error && e.message === 'decode_failed' ? 'decode_failed' : 'upload_failed',
        );
      }
      const supabase = createClient();
      const path = albumPhotoPath(userId, albumId, crypto.randomUUID());
      const { error: uploadError } = await supabase.storage
        .from(ALBUM_PHOTOS_BUCKET)
        .upload(path, clean, { contentType: 'image/jpeg', upsert: false });
      if (uploadError) throw albumError('upload_failed');

      const result = await addAlbumPhoto({ albumId, photoPath: path });
      if (!result.ok) {
        await supabase.storage.from(ALBUM_PHOTOS_BUCKET).remove([path]);
        throw albumError(result.error);
      }
      return undefined;
    },
    onSettled: invalidate,
  });
}

export function useDeleteAlbumPhoto() {
  const invalidate = useInvalidateAlbums();
  return useMutation<undefined, AlbumMutationError, string>({
    mutationFn: async (photoId) => unwrap(await deleteAlbumPhoto(photoId)),
    onSettled: invalidate,
  });
}

export function useRevokeAlbumAccess() {
  const invalidate = useInvalidateAlbums();
  return useMutation<undefined, AlbumMutationError, { albumId: string; userId: string }>({
    mutationFn: async (input) => unwrap(await revokeAlbumAccess(input)),
    onSettled: invalidate,
  });
}

/** Zdieľa album v konverzácii a vloží kartu do cache správ (Realtime ju potom iba prepíše). */
export function useShareAlbum(conversationId: string) {
  const queryClient = useQueryClient();
  return useMutation<ChatMessage, AlbumMutationError, { albumId: string; duration: ShareDuration }>(
    {
      mutationFn: async ({ albumId, duration }) => {
        const result = await shareAlbum({ conversationId, albumId, duration });
        if (!result.ok) throw albumError(result.error);
        return result.data;
      },
      onSuccess: (message) => {
        queryClient.setQueryData<MessagesData>(chatKeys.messages(conversationId), (data) =>
          upsertMessage(data, message),
        );
        void queryClient.invalidateQueries({ queryKey: chatKeys.conversations });
        void queryClient.invalidateQueries({ queryKey: albumKeys.all });
      },
    },
  );
}

export type SharedAlbum = {
  status: AlbumCardStatus;
  albumId: string | null;
  title: string | null;
  photoCount: number;
  expiresAt: string | null;
  photoPaths: string[];
};

/**
 * Obsah karty albumu (RPC get_shared_album). `version` = stav karty zo správy – keď ju
 * Realtime zmení (odobratie), načíta sa znova.
 */
export function useSharedAlbum(messageId: string, version: string) {
  return useQuery({
    queryKey: albumKeys.shared(messageId, version),
    staleTime: ALBUM_URL_STALE_MS,
    queryFn: async (): Promise<SharedAlbum> => {
      const { data, error } = await createClient().rpc('get_shared_album', {
        p_message_id: messageId,
      });
      if (error) throw error;
      const row = data[0];
      const status: AlbumCardStatus =
        row?.status === 'active' || row?.status === 'expired' ? row.status : 'revoked';
      return {
        status,
        albumId: row?.album_id ?? null,
        title: row?.title ?? null,
        photoCount: row?.photo_count ?? 0,
        expiresAt: row?.expires_at ?? null,
        photoPaths: row?.photo_paths ?? [],
      };
    },
  });
}
