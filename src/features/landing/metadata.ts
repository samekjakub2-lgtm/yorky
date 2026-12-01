import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { seoMetadata } from '@/features/seo/metadata';
import { HOME_PATHS } from '@/features/seo/paths';
import type { Locale } from '@/i18n/config';

/** Úvodka je indexovateľná: `/` (jazyk z cookie, pre vyhľadávače slovenčina) a `/cs`. */
export async function landingMetadata(locale: Locale): Promise<Metadata> {
  const t = await getTranslations({ locale, namespace: 'landing' });
  const tSeo = await getTranslations({ locale, namespace: 'seo' });
  return seoMetadata({
    locale,
    paths: HOME_PATHS,
    title: t('metaTitle'),
    description: t('metaDescription'),
    imageAlt: tSeo('ogImageAlt'),
  });
}
