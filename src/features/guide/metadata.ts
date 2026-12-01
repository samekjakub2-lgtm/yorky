import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { findArticle } from '@/features/guide/content';
import { seoMetadata } from '@/features/seo/metadata';
import { GUIDE_PATHS, guidePath } from '@/features/seo/paths';
import type { Locale } from '@/i18n/config';

export async function guideIndexMetadata(locale: Locale): Promise<Metadata> {
  const t = await getTranslations({ locale, namespace: 'guide' });
  const tSeo = await getTranslations({ locale, namespace: 'seo' });
  return seoMetadata({
    locale,
    paths: GUIDE_PATHS,
    title: t('metaTitle'),
    description: t('metaDescription'),
    imageAlt: tSeo('ogImageAlt'),
  });
}

export async function articleMetadata(locale: Locale, slug: string): Promise<Metadata> {
  const article = findArticle(locale, slug);
  if (!article) return {};
  const tSeo = await getTranslations({ locale, namespace: 'seo' });
  const text = article.texts[locale];
  return seoMetadata({
    locale,
    paths: {
      sk: guidePath('sk', article.texts.sk.slug),
      cs: guidePath('cs', article.texts.cs.slug),
    },
    title: text.seoTitle ?? text.title,
    description: text.description,
    imageAlt: tSeo('ogImageAlt'),
    article: { publishedTime: article.publishedAt, modifiedTime: article.updatedAt },
  });
}
