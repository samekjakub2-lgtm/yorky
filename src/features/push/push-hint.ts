/**
 * Pamäť výzvy „Zapnúť upozornenia“ na tomto zariadení: koľkokrát ju používateľ odmietol a kedy
 * naposledy (`<počet>.<RRRR-MM-DD>`). Nič iné sa neukladá.
 */
export const PUSH_HINT_COOKIE = 'yorky_push_hint';
/** Prehliadače dlhšiu platnosť skracujú na 400 dní. */
export const PUSH_HINT_MAX_AGE = 60 * 60 * 24 * 400;

/** Po druhom odmietnutí sa už nepýtame. */
export const MAX_DISMISSALS = 2;
export const REMIND_AFTER_DAYS = 14;

const DAY_MS = 24 * 60 * 60_000;

export type PushHint = { dismissals: number; lastDay: string };

export function parsePushHint(value: string | undefined): PushHint | null {
  const match = /^([1-9])\.(\d{4}-\d{2}-\d{2})$/.exec(value ?? '');
  if (!match || Number.isNaN(Date.parse(match[2]))) return null;
  return { dismissals: Number(match[1]), lastDay: match[2] };
}

/** Smie sa výzva ukázať? Prvýkrát hneď, po jednom odmietnutí o 14 dní, po druhom nikdy. */
export function canShowPushPrompt(hint: PushHint | null, now: number): boolean {
  if (!hint) return true;
  if (hint.dismissals >= MAX_DISMISSALS) return false;
  return now - Date.parse(hint.lastDay) >= REMIND_AFTER_DAYS * DAY_MS;
}

/** Hodnota cookie po ďalšom odmietnutí. */
export function nextPushHint(hint: PushHint | null, now: number): string {
  const dismissals = Math.min((hint?.dismissals ?? 0) + 1, MAX_DISMISSALS);
  return `${dismissals}.${new Date(now).toISOString().slice(0, 10)}`;
}
