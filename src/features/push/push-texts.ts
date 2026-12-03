import cs from '../../../messages/cs.json';
import sk from '../../../messages/sk.json';

/**
 * Text Web Push upozornenia skladá service worker (src/app/sw.ts) z prekladov.
 * Payload obsahuje iba typ udalosti a jazyk – nikdy text správy, meno ani ID (CLAUDE.md, pravidlo 6).
 * Samostatný modul, aby sa dal testovať bez service workera.
 */

export type PushType = 'message' | 'like' | 'match' | 'tap' | 'verification' | 'premium';

type PushLang = 'sk' | 'cs';

/** Payload: { type, lang } – nič iné (CLAUDE.md, pravidlo 6). */
export function parsePush(
  data: { json(): unknown } | null,
  fallbackLanguage: string,
): { type: PushType; lang: PushLang } {
  let raw: unknown;
  try {
    raw = data?.json();
  } catch {
    raw = null;
  }
  const record = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  const type = record.type;
  const lang = record.lang;
  return {
    type:
      type === 'match' ||
      type === 'like' ||
      type === 'tap' ||
      type === 'verification' ||
      type === 'premium'
        ? type
        : 'message',
    // Jazyk z účtu (ručná voľba); staršie upozornenia bez neho → jazyk zariadenia.
    lang:
      lang === 'sk' || lang === 'cs'
        ? lang
        : fallbackLanguage.toLowerCase().startsWith('cs')
          ? 'cs'
          : 'sk',
  };
}

export function pushTexts(type: PushType, lang: PushLang) {
  const push = lang === 'cs' ? cs.push : sk.push;
  switch (type) {
    case 'match':
      return { title: push.newMatchTitle, body: push.newMatchBody };
    case 'like':
      return { title: push.newLikeTitle, body: push.newLikeBody };
    case 'tap':
      return { title: push.newTapTitle, body: push.newTapBody };
    // Bez výsledku (schválené/zamietnuté) – notifikácia na zamknutej obrazovke nič neprezradí.
    case 'verification':
      return { title: push.verificationTitle, body: push.verificationBody };
    // Bez dátumu a správy od admina – tie sa ukážu až v appke po prihlásení.
    case 'premium':
      return { title: push.premiumTitle, body: push.premiumBody };
    default:
      return { title: push.newMessageTitle, body: push.newMessageBody };
  }
}
