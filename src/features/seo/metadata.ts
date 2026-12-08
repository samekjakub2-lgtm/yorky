import type { Metadata } from 'next';

import { SITE_URL } from '@/config/legal';
import type { Locale } from '@/i18n/config';

export const SITE_NAME = 'Yorky';

/** Zdieľaný obrázok pre sociálne siete – neutrálny, bez fotiek ľudí. */
export const OG_IMAGE = { path: '/og/yorky.jpg', width: 1200, height: 630 } as const;

/**
 * Symbol loga pre vyhľadávače. Google vo výsledkoch ukazuje favicon úvodky – štvorcový, násobok
 * 48 px, súbor musí byť povolený v robots.txt (`/brand/`). Iba verejné stránky: vnútri aplikácie
 * a na ploche telefónu ostáva neutrálna ikona „Y“ (diskrétnosť).
 */
export const BRAND_ICON_SIZES = [48, 96, 192] as const;
export const BRAND_LOGO = { path: '/brand/yorky-favicon-512.png', size: 512 } as const;
export const NEUTRAL_APPLE_ICON = '/icons/apple-touch-icon.png';

export const BRAND_ICONS = {
  icon: BRAND_ICON_SIZES.map((size) => ({
    url: `/brand/yorky-favicon-${size}.png`,
    sizes: `${size}x${size}`,
    type: 'image/png',
  })),
  apple: NEUTRAL_APPLE_ICON,
} satisfies Metadata['icons'];

const OG_LOCALE: Record<Locale, string> = { sk: 'sk_SK', cs: 'cs_CZ' };
const HREFLANG: Record<Locale, string> = { sk: 'sk-SK', cs: 'cs-CZ' };

export const absoluteUrl = (path: string) => `${SITE_URL}${path === '/' ? '' : path}`;

/** Jazykové verzie stránky pre `hreflang` (x-default = slovenčina). */
export function languageAlternates(paths: Record<Locale, string>) {
  return {
    [HREFLANG.sk]: absoluteUrl(paths.sk),
    [HREFLANG.cs]: absoluteUrl(paths.cs),
    'x-default': absoluteUrl(paths.sk),
  };
}

type SeoInput = {
  locale: Locale;
  /** Cesty oboch jazykových verzií – canonical je tá v `locale`. */
  paths: Record<Locale, string>;
  title: string;
  description: string;
  imageAlt: string;
  article?: { publishedTime: string; modifiedTime: string };
};

/**
 * Metadata verejnej stránky: titulok, popis, canonical, hreflang, OpenGraph a Twitter.
 * Prepíše globálny `noindex` z root layoutu – indexujú sa iba stránky, ktoré túto funkciu volajú.
 */
export function seoMetadata({
  locale,
  paths,
  title,
  description,
  imageAlt,
  article,
}: SeoInput): Metadata {
  const url = absoluteUrl(paths[locale]);
  const fullTitle = title.includes(SITE_NAME) ? title : `${title} · ${SITE_NAME}`;
  const image = {
    url: absoluteUrl(OG_IMAGE.path),
    width: OG_IMAGE.width,
    height: OG_IMAGE.height,
    alt: imageAlt,
  };
  const otherLocale: Locale = locale === 'sk' ? 'cs' : 'sk';
  return {
    title: { absolute: fullTitle },
    description,
    alternates: { canonical: url, languages: languageAlternates(paths) },
    openGraph: {
      siteName: SITE_NAME,
      title: fullTitle,
      description,
      url,
      locale: OG_LOCALE[locale],
      alternateLocale: [OG_LOCALE[otherLocale]],
      images: [image],
      ...(article
        ? {
            type: 'article',
            publishedTime: article.publishedTime,
            modifiedTime: article.modifiedTime,
          }
        : { type: 'website' }),
    },
    twitter: { card: 'summary_large_image', title: fullTitle, description, images: [image] },
    icons: BRAND_ICONS,
    robots: { index: true, follow: true },
  };
}
