/** Téma aplikácie. Predvolený je tmavý režim („teplé nočné mesto“), svetlý je voľba v profile. */
export const themes = ['dark', 'light'] as const;
export type Theme = (typeof themes)[number];

export const DEFAULT_THEME: Theme = 'dark';
/** Cookie s voľbou témy na tomto zariadení (nie je osobný údaj, neukladá sa do účtu). */
export const THEME_COOKIE = 'yorky_theme';
export const THEME_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

/** Farba lišty prehliadača / stavového riadku pre danú tému (= `--background`). */
export const THEME_COLOR: Record<Theme, string> = { dark: '#0b0820', light: '#fff6ef' };

export function isTheme(value: unknown): value is Theme {
  return typeof value === 'string' && (themes as readonly string[]).includes(value);
}

/** Hodnota cookie → téma; chýbajúca alebo neplatná = predvolená tmavá. */
export function resolveTheme(cookieValue: string | undefined): Theme {
  return isTheme(cookieValue) ? cookieValue : DEFAULT_THEME;
}
