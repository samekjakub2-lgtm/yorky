'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { addMyPhoto, deleteMyPhoto, reorderMyPhotos } from '@/features/profile/actions';
import { stripMetadataAndResize } from '@/lib/platform/images';
import { retryUnlessRateLimited } from '@/lib/query-errors';
import { createClient, PROFILE_PHOTOS_BUCKET } from '@/lib/supabase/client';
import type { Database } from '@/types/database';

/** Platnosť podpísaných URL fotiek; v cache ich držíme kratšie, aby nevypršali na obrazovke. */
const SIGNED_URL_TTL_SECONDS = 600;
const SIGNED_URL_STALE_MS = 5 * 60_000;

export const profileKeys = {
  mine: ['profile', 'mine'] as const,
  myPhotos: ['profile', 'mine', 'photos'] as const,
  detail: (id: string) => ['profile', id] as const,
  signedUrls: (paths: readonly string[]) => ['photos', 'signed', ...paths] as const,
};

export function useMyProfile() {
  return useQuery({
    queryKey: profileKeys.mine,
    queryFn: async () => {
      const { data, error } = await createClient().from('profiles').select('*').maybeSingle();
      if (error) throw error;
      return data;
    },
  });
}

/** Cudzí profil – iba cez RPC (vracia pásmo vzdialenosti, nikdy polohu). */
export function useProfile(userId: string) {
  return useQuery({
    queryKey: profileKeys.detail(userId),
    retry: retryUnlessRateLimited,
    queryFn: async () => {
      const { data, error } = await createClient().rpc('get_profile', { p_user_id: userId });
      if (error) throw error;
      return data[0] ?? null;
    },
  });
}

/** Riadok z RPC get_profile (verejné polia cudzieho profilu, nikdy poloha). */
export type PublicProfile = Database['public']['Functions']['get_profile']['Returns'][number];

/** Moje fotky (RLS: iba vlastné riadky) zoradené podľa pozície; prvá je hlavná. */
export function useMyPhotos() {
  return useQuery({
    queryKey: profileKeys.myPhotos,
    queryFn: async () => {
      const { data, error } = await createClient()
        .from('profile_photos')
        .select('id, storage_path, position')
        .order('position');
      if (error) throw error;
      return data;
    },
  });
}

/**
 * Podpísané URL pre zoznam ciest (jedna dávková požiadavka). Vracia mapu cesta → URL.
 * Bucket je privátny; URL žijú krátko a necachuje ich service worker.
 */
export function useSignedPhotoUrls(paths: readonly string[]) {
  const unique = [...new Set(paths)].sort();
  return useQuery({
    queryKey: profileKeys.signedUrls(unique),
    enabled: unique.length > 0,
    staleTime: SIGNED_URL_STALE_MS,
    gcTime: SIGNED_URL_STALE_MS,
    queryFn: async () => {
      const signed = await getSignedPhotoUrls(unique, SIGNED_URL_TTL_SECONDS);
      const map = new Map<string, string>();
      for (const item of signed) {
        if (item.path && item.signedUrl) map.set(item.path, item.signedUrl);
      }
      return map;
    },
  });
}

/**
 * Nahrá fotku do privátneho bucketu. Súbor sa najprv prekóduje (bez EXIF/GPS) –
 * pôvodný súbor zo zariadenia sa nikdy nenahráva. Riadok v DB zapíše Server Action.
 */
export async function uploadProfilePhoto(userId: string, file: File) {
  const supabase = createClient();
  const clean = await stripMetadataAndResize(file);
  const path = `${userId}/${crypto.randomUUID()}.jpg`;

  const { error: uploadError } = await supabase.storage
    .from(PROFILE_PHOTOS_BUCKET)
    .upload(path, clean, { contentType: 'image/jpeg', upsert: false });
  if (uploadError) throw new Error('upload_failed');

  const result = await addMyPhoto(path);
  if (!result.ok) {
    // Bez riadku v DB by súbor ostal osirelý – uprac ho.
    await supabase.storage.from(PROFILE_PHOTOS_BUCKET).remove([path]);
    throw new Error(result.error);
  }
  return path;
}

/**
 * Nahrá jednu alebo viac fotiek postupne (poradie výberu = poradie v albume). Vráti počet
 * nahraných; pri chybe sa zastaví a už nahrané fotky ostanú.
 */
export function useUploadPhoto(userId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (files: readonly File[]) => {
      let uploaded = 0;
      for (const file of files) {
        await uploadProfilePhoto(userId, file);
        uploaded += 1;
        await queryClient.invalidateQueries({ queryKey: profileKeys.myPhotos });
      }
      return uploaded;
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: profileKeys.myPhotos }),
  });
}

type MyPhoto = { id: string; storage_path: string; position: number };

/**
 * Zmena poradia fotiek (prvá = profilová). Optimisticky prekreslí album aj avatar v hlavičke,
 * pri chybe vráti pôvodné poradie.
 */
export function useReorderPhotos() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (ids: string[]) => {
      const result = await reorderMyPhotos(ids);
      if (!result.ok) throw new Error(result.error);
    },
    onMutate: async (ids) => {
      await queryClient.cancelQueries({ queryKey: profileKeys.myPhotos });
      const previous = queryClient.getQueryData<MyPhoto[]>(profileKeys.myPhotos);
      if (previous) {
        const byId = new Map(previous.map((p) => [p.id, p]));
        const next = ids.flatMap((id, position) => {
          const photo = byId.get(id);
          return photo ? [{ ...photo, position }] : [];
        });
        queryClient.setQueryData(profileKeys.myPhotos, next);
      }
      return { previous };
    },
    onError: (_error, _ids, context) => {
      if (context?.previous) queryClient.setQueryData(profileKeys.myPhotos, context.previous);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: profileKeys.myPhotos }),
  });
}

export function useDeletePhoto() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (photoId: string) => {
      const result = await deleteMyPhoto(photoId);
      if (!result.ok) throw new Error(result.error);
    },
    // Zmazanie overených fotiek môže odobrať odznak (trigger v DB) – obnov aj stav overenia.
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: profileKeys.myPhotos }),
        queryClient.invalidateQueries({ queryKey: ['verification'] }),
      ]),
  });
}

/** Podpísané URL s krátkou platnosťou (bucket je privátny). Nikdy ich necachuj v SW. */
export async function getSignedPhotoUrls(
  paths: string[],
  expiresInSeconds = SIGNED_URL_TTL_SECONDS,
) {
  if (paths.length === 0) return [];
  const { data, error } = await createClient()
    .storage.from(PROFILE_PHOTOS_BUCKET)
    .createSignedUrls(paths, expiresInSeconds);
  if (error) throw error;
  return data;
}
