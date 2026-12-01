import { z } from '@/lib/zod';

/** Privátny bucket súkromných albumov (oddelený od profilových fotiek, ktoré vidí okolie). */
export const ALBUM_PHOTOS_BUCKET = 'album-photos';

/** Podpísané URL fotiek albumu žijú krátko – iba na prezeranie v otvorenom okne. */
export const ALBUM_URL_TTL_SECONDS = 60;
export const ALBUM_URL_STALE_MS = 45_000;

/** Limity (zobrazenie v UI; vynucuje ich databáza). */
export const ALBUM_LIMITS = {
  free: { albums: 1, photos: 3 },
  premium: { albums: 3, photos: 6 },
} as const;

export function albumLimits(isPremium: boolean) {
  return isPremium ? ALBUM_LIMITS.premium : ALBUM_LIMITS.free;
}

export const AlbumTitleSchema = z.string().trim().min(1).max(40);

export const ShareDurationSchema = z.enum(['forever', '1h', '24h']);
export type ShareDuration = z.infer<typeof ShareDurationSchema>;

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const PATH_RE = new RegExp(`^(${UUID})/(${UUID})/${UUID}\\.jpg$`);

/** Cesta súboru: "<user_id>/<album_id>/<uuid>.jpg" (rovnako overuje DB aj Storage). */
export function albumPhotoPath(userId: string, albumId: string, fileId: string): string {
  return `${userId}/${albumId}/${fileId}.jpg`;
}

/** Patrí cesta danému vlastníkovi a albumu? */
export function isAlbumPhotoPathFor(path: string, userId: string, albumId: string): boolean {
  const match = PATH_RE.exec(path);
  return match !== null && match[1] === userId && match[2] === albumId;
}

/**
 * Ktoré albumy a fotky sú aktívne podľa limitu (rovnako ako private.album_is_unlocked
 * a private.album_photo_unlocked): najstaršie albumy a prvé fotky podľa poradia.
 * Nadlimitné po poklese z Prémia sú zamknuté, nie zmazané.
 */
export function isAlbumUnlocked(index: number, isPremium: boolean): boolean {
  return index < albumLimits(isPremium).albums;
}

export function isAlbumPhotoUnlocked(index: number, isPremium: boolean): boolean {
  return index < albumLimits(isPremium).photos;
}

/** Stav karty albumu v chate. */
export type AlbumCardStatus = 'active' | 'expired' | 'revoked';

/** Stav podľa stĺpcov správy – server ho vynucuje aj tak, toto iba prepne UI bez čakania. */
export function albumCardStatusFromMessage(
  message: {
    album_id: string | null;
    album_revoked_at: string | null;
    album_expires_at: string | null;
  },
  now: number,
): AlbumCardStatus {
  if (message.album_revoked_at || !message.album_id) return 'revoked';
  if (message.album_expires_at && Date.parse(message.album_expires_at) <= now) return 'expired';
  return 'active';
}
