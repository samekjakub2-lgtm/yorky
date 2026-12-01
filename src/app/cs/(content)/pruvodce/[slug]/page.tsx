import { notFound } from 'next/navigation';

import { findArticle } from '@/features/guide/content';
import { ArticleView } from '@/features/guide/article-view';
import { articleMetadata } from '@/features/guide/metadata';

type SlugParams = { params: Promise<{ slug: string }> };

// Obsah je v kóde (content/); stránka sa renderuje na serveri (root layout číta jazyk).
export async function generateMetadata({ params }: SlugParams) {
  return articleMetadata('cs', (await params).slug);
}

export default async function ArticlePage({ params }: SlugParams) {
  const article = findArticle('cs', (await params).slug);
  if (!article) notFound();
  return <ArticleView article={article} locale="cs" />;
}
