import type { Locale } from '@/i18n/config';

/**
 * Verejný obsah pre vyhľadávače (Sprievodca, mestá, úvodka v češtine).
 *
 * Aplikácia nemá v URL jazykový prefix (jazyk berie z cookie). Verejný obsah je výnimka:
 * kvôli `hreflang` má každý jazyk vlastnú adresu – slovenčina bez prefixu, čeština pod `/cs`.
 * Modul nemá ďalšie importy, aby ho mohol použiť aj `src/proxy.ts`.
 */

/** Hlavička požiadavky, ktorou proxy určí jazyk verejnej stránky podľa URL. */
export const CONTENT_LOCALE_HEADER = 'x-yorky-locale';

export const HOME_PATHS = { sk: '/', cs: '/cs' } as const satisfies Record<Locale, string>;
export const GUIDE_PATHS = { sk: '/sprievodca', cs: '/cs/pruvodce' } as const satisfies Record<
  Locale,
  string
>;
export const CITY_PATHS = { sk: '/mesta', cs: '/cs/mesta' } as const satisfies Record<
  Locale,
  string
>;

/** Prefixy verejného obsahu – indexovateľné a vždy prístupné bez prihlásenia. */
export const PUBLIC_CONTENT_PREFIXES = [GUIDE_PATHS.sk, CITY_PATHS.sk, HOME_PATHS.cs] as const;

function matchesPrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

/** Patrí adresa do verejného obsahu (okrem úvodky `/`)? */
export function isPublicContentPath(pathname: string): boolean {
  return PUBLIC_CONTENT_PREFIXES.some((prefix) => matchesPrefix(pathname, prefix));
}

/** Jazyk verejnej stránky daný jej URL; `null` = jazyk podľa cookie (zvyšok aplikácie). */
export function contentLocaleForPath(pathname: string): Locale | null {
  if (matchesPrefix(pathname, HOME_PATHS.cs)) return 'cs';
  if (isPublicContentPath(pathname)) return 'sk';
  return null;
}

export const guidePath = (locale: Locale, slug?: string) =>
  slug ? `${GUIDE_PATHS[locale]}/${slug}` : GUIDE_PATHS[locale];

export const cityPath = (locale: Locale, slug: string) => `${CITY_PATHS[locale]}/${slug}`;
