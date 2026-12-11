import type { Locale } from '@/i18n/config';

/** Kategórie Sprievodcu (názvy a popisy v prekladoch `guide.categories`). */
export const GUIDE_CATEGORIES = ['news', 'comingOut', 'safety', 'dating'] as const;
export type GuideCategory = (typeof GUIDE_CATEGORIES)[number];

/** Text článku v jednom jazyku. Telo je Markdown (podmnožina – viď `markdown.tsx`). */
export type ArticleText = {
  slug: string;
  /** Nadpis H1 a základ `<title>` (do ~60 znakov). */
  title: string;
  /** Kratší `<title>`, ak je nadpis H1 pre vyhľadávače príliš dlhý. */
  seoTitle?: string;
  /** `<meta name="description">` a perex (do ~160 znakov). */
  description: string;
  body: string;
};

export type Article = {
  /** Stabilný identifikátor – spája jazykové verzie a súvisiace články. */
  id: string;
  category: GuideCategory;
  /** Dátumy RRRR-MM-DD. */
  publishedAt: string;
  updatedAt: string;
  /** Ručne vybrané súvisiace články (doplnia sa článkami z rovnakej kategórie). */
  related?: readonly string[];
  texts: Record<Locale, ArticleText>;
};
