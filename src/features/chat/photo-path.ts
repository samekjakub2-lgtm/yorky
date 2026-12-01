/** Privátny bucket na fotky v chate (CLAUDE.md – iba podpísané URL s krátkou platnosťou). */
export const CHAT_PHOTOS_BUCKET = 'chat-photos';

/** Platnosť podpísaného URL fotky v chate a ako dlho ho držíme v pamäti. */
export const CHAT_PHOTO_URL_TTL_SECONDS = 600;
export const CHAT_PHOTO_URL_STALE_MS = 5 * 60_000;

/** Max. veľkosť vybraného súboru pred prekódovaním (výsledok má max. 1600 px). */
export const CHAT_PHOTO_MAX_INPUT_BYTES = 25 * 1024 * 1024;

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const PATH_RE = new RegExp(`^(${UUID})/(${UUID})/${UUID}\\.jpg$`);
const ONCE_PATH_RE = new RegExp(`^(${UUID})/(${UUID})/once/${UUID}\\.jpg$`);

/** Jednorazová fotka (Prémium) žije iba krátko: URL na 10 s, prehliadač ju nesmie cachovať. */
export const VIEW_ONCE_URL_TTL_SECONDS = 10;
export const VIEW_ONCE_SECONDS = 10;

/**
 * Cesta súboru: "<conversation_id>/<sender_id>/<uuid>.jpg", jednorazová fotka v podpriečinku
 * "once/" (rovnako overuje DB aj Storage).
 */
export function chatPhotoPath(
  conversationId: string,
  senderId: string,
  fileId: string,
  viewOnce = false,
): string {
  return `${conversationId}/${senderId}/${viewOnce ? 'once/' : ''}${fileId}.jpg`;
}

/** Patrí cesta danej konverzácii a odosielateľovi? */
export function isChatPhotoPathFor(
  path: string,
  conversationId: string,
  senderId: string,
  viewOnce = false,
): boolean {
  const match = (viewOnce ? ONCE_PATH_RE : PATH_RE).exec(path);
  return match !== null && match[1] === conversationId && match[2] === senderId;
}
