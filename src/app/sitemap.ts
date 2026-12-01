import type { MetadataRoute } from 'next';

import { LEGAL_PATHS, PRIVACY_VERSION, TERMS_VERSION } from '@/config/legal';
import { CITIES, CITIES_UPDATED_AT } from '@/features/cities/content';
import { ARTICLES, latestUpdate } from '@/features/guide/content';
import { absoluteUrl, languageAlternates } from '@/features/seo/metadata';
import { cityPath, GUIDE_PATHS, guidePath, HOME_PATHS } from '@/features/seo/paths';
import type { Locale } from '@/i18n/config';

const LOCALES: Locale[] = ['sk', 'cs'];

/** Obe jazykové verzie stránky, každá s odkazmi hreflang na seba navzájom. */
function localized(paths: Record<Locale, string>, lastModified: string): MetadataRoute.Sitemap {
  return LOCALES.map((locale) => ({
    url: absoluteUrl(paths[locale]),
    lastModified,
    alternates: { languages: languageAlternates(paths) },
  }));
}

export default function sitemap(): MetadataRoute.Sitemap {
  const updated = latestUpdate();
  return [
    ...localized(HOME_PATHS, updated),
    ...localized(GUIDE_PATHS, updated),
    ...ARTICLES.flatMap((article) =>
      localized(
        { sk: guidePath('sk', article.texts.sk.slug), cs: guidePath('cs', article.texts.cs.slug) },
        article.updatedAt,
      ),
    ),
    ...CITIES.flatMap((city) =>
      localized(
        { sk: cityPath('sk', city.slug), cs: cityPath('cs', city.slug) },
        CITIES_UPDATED_AT,
      ),
    ),
    { url: absoluteUrl(LEGAL_PATHS.terms), lastModified: TERMS_VERSION },
    { url: absoluteUrl(LEGAL_PATHS.privacy), lastModified: PRIVACY_VERSION },
    { url: absoluteUrl(LEGAL_PATHS.contact), lastModified: PRIVACY_VERSION },
  ];
}
