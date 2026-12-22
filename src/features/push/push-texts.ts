import cs from '../../../messages/cs.json';
import sk from '../../../messages/sk.json';

/**
 * Text Web Push upozornenia skladá service worker (src/app/sw.ts) z prekladov.
 * Payload obsahuje iba typ udalosti a jazyk – nikdy text správy, meno ani ID (CLAUDE.md, pravidlo 6).
 * Samostatný modul, aby sa dal testovať bez service workera.
 */

export type PushType =
  'message' | 'like' | 'match' | 'tap' | 'verification' | 'premium' | 'album_request' | 'report';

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
      type === 'premium' ||
      type === 'album_request' ||
      type === 'report'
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
    // Bez mena žiadateľa – kto žiada, uvidí vlastník až v chate po prihlásení.
    case 'album_request':
      return { title: push.albumRequestTitle, body: push.albumRequestBody };
    // Nové nahlásenie pre moderátora – text neprezradí rolu ani čoho sa týka.
    case 'report':
      return { title: push.reportTitle, body: push.reportBody };
    default:
      return { title: push.newMessageTitle, body: push.newMessageBody };
  }
}

/**
 * Možnosti pre `showNotification`. `renotify: true` je nutné: s rovnakým `tag` by nové upozornenie
 * iba potichu nahradilo staré, ktoré ešte visí v lište (bez zvuku, vibrácie a vyskakovacieho okna) –
 * používateľ tak po prvej neodkliknutej notifikácii ďalšie vôbec nepostrehol.
 */
export function notificationOptions(type: PushType, body: string, url: string) {
  return {
    body,
    icon: '/icons/icon-192.png',
    badge: '/icons/badge-96.png',
    tag: type, // nové upozornenie nahradí staré, nehromadia sa…
    renotify: true, // …ale vždy znova upozorní
    timestamp: Date.now(),
    data: { url },
  };
}
