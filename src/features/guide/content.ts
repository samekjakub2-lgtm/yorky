import { ARTICLES } from '../../../content/guide';
import type { Locale } from '@/i18n/config';

import type { Article, GuideCategory } from './types';

export { ARTICLES };

/** Článok podľa slugu v danom jazyku (slugy sa medzi jazykmi líšia). */
export function findArticle(locale: Locale, slug: string): Article | undefined {
  return ARTICLES.find((article) => article.texts[locale].slug === slug);
}

/** Články kategórie; novinky od najnovšej (pri rovnakom dátume v poradí zo zoznamu). */
export function articlesInCategory(category: GuideCategory): Article[] {
  const articles = ARTICLES.filter((article) => article.category === category);
  if (category !== 'news') return articles;
  return [...articles].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
}

export function articleById(id: string): Article | undefined {
  return ARTICLES.find((article) => article.id === id);
}

/** 2–3 súvisiace články: najprv ručne vybrané, potom z rovnakej kategórie, potom ostatné. */
export function relatedArticles(article: Article, limit = 3): Article[] {
  const picked: Article[] = [];
  const add = (candidate: Article | undefined) => {
    if (!candidate || candidate.id === article.id || picked.includes(candidate)) return;
    if (picked.length < limit) picked.push(candidate);
  };
  for (const id of article.related ?? []) add(articleById(id));
  for (const candidate of articlesInCategory(article.category)) add(candidate);
  for (const candidate of ARTICLES) add(candidate);
  return picked;
}

/** Počet slov tela článku (bez Markdown značiek). */
export function wordCount(markdown: string): number {
  return markdown
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[#>*_\-[\]]/g, ' ')
    .split(/\s+/)
    .filter((word) => /\p{L}/u.test(word)).length;
}

/** Odhad času čítania v minútach (~200 slov za minútu). */
export function readingMinutes(markdown: string): number {
  return Math.max(1, Math.round(wordCount(markdown) / 200));
}

/** Najnovší dátum aktualizácie – pre sitemap a zoznam článkov. */
export function latestUpdate(): string {
  return (
    ARTICLES.map((article) => article.updatedAt)
      .sort()
      .at(-1) ?? '2026-12-01'
  );
}
