import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { findCity } from '@/features/cities/content';
import { seoMetadata } from '@/features/seo/metadata';
import { cityPath } from '@/features/seo/paths';
import type { Locale } from '@/i18n/config';

export async function cityMetadata(locale: Locale, slug: string): Promise<Metadata> {
  const city = findCity(slug);
  if (!city) return {};
  const tSeo = await getTranslations({ locale, namespace: 'seo' });
  const text = city.texts[locale];
  return seoMetadata({
    locale,
    paths: { sk: cityPath('sk', slug), cs: cityPath('cs', slug) },
    title: text.metaTitle,
    description: text.description,
    imageAlt: tSeo('ogImageAlt'),
  });
}
