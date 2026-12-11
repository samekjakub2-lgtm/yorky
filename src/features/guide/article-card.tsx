import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { getFormatter, getTranslations } from 'next-intl/server';

import { readingMinutes } from '@/features/guide/content';
import type { Article } from '@/features/guide/types';
import { guidePath } from '@/features/seo/paths';
import type { Locale } from '@/i18n/config';

/** Karta článku v zozname a v súvisiacich článkoch – celá je odkaz (veľký dotykový cieľ). */
export async function ArticleCard({ article, locale }: { article: Article; locale: Locale }) {
  const t = await getTranslations({ locale, namespace: 'guide' });
  const format = await getFormatter({ locale });
  const text = article.texts[locale];
  // Pri novinkách je dátum súčasť správy – zobrazí sa hneď pri kategórii.
  const published =
    article.category === 'news'
      ? format.dateTime(new Date(`${article.publishedAt}T00:00:00Z`), {
          dateStyle: 'long',
          timeZone: 'UTC',
        })
      : null;
  return (
    <Link
      href={guidePath(locale, text.slug)}
      className="bg-surface group flex flex-col gap-2 rounded-2xl p-4 transition-opacity active:opacity-80">
      <span className="text-accent text-xs font-semibold">
        {t(`categories.${article.category}.title`)}
        {published ? ` · ${published}` : null}
      </span>
      <span className="text-lg leading-snug font-bold text-balance">{text.title}</span>
      <span className="text-muted line-clamp-3 text-sm">{text.description}</span>
      <span className="text-muted mt-1 flex items-center justify-between text-xs">
        {t('readingTime', { minutes: readingMinutes(text.body) })}
        <ArrowRight aria-hidden className="text-accent size-4" />
      </span>
    </Link>
  );
}
