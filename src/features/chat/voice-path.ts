/** Privátny bucket na hlasové správy (iba podpísané URL s krátkou platnosťou). */
export const CHAT_VOICE_BUCKET = 'chat-voice';

/** Dĺžka hlasovky – rovnaké hranice stráži DB (messages_voice_duration_check). */
export const VOICE_MIN_MS = 1_000;
export const VOICE_MAX_MS = 60_000;

/** Max. veľkosť súboru – rovnaký limit má bucket (1 MB). */
export const VOICE_MAX_BYTES = 1024 * 1024;

/** Podpísané URL slúži iba na stiahnutie do Blobu, preto stačí krátka platnosť. */
export const CHAT_VOICE_URL_TTL_SECONDS = 60;
/** Ako dlho držíme stiahnutú hlasovku v pamäti (TanStack Query). */
export const CHAT_VOICE_CACHE_MS = 5 * 60_000;

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const PATH_RE = new RegExp(`^(${UUID})/(${UUID})/${UUID}\\.(m4a|webm|ogg)$`);

/** Cesta súboru: "<conversation_id>/<sender_id>/<uuid>.<m4a|webm|ogg>" (rovnako overuje DB aj Storage). */
export function chatVoicePath(
  conversationId: string,
  senderId: string,
  fileId: string,
  extension: string,
): string {
  return `${conversationId}/${senderId}/${fileId}.${extension}`;
}

/** Patrí cesta danej konverzácii a odosielateľovi? */
export function isChatVoicePathFor(
  path: string,
  conversationId: string,
  senderId: string,
): boolean {
  const match = PATH_RE.exec(path);
  return match !== null && match[1] === conversationId && match[2] === senderId;
}

/** Dĺžka pre server: zaokrúhlená a orezaná na povolený rozsah; null = príliš krátka. */
export function clampVoiceDuration(ms: number): number | null {
  if (!Number.isFinite(ms) || ms < VOICE_MIN_MS) return null;
  return Math.min(Math.round(ms), VOICE_MAX_MS);
}

/** „0:07“, „1:00“ – čas hlasovky (bez jazykových rozdielov). */
export function formatVoiceDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.round(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}
