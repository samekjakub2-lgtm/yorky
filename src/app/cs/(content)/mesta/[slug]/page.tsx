import { notFound } from 'next/navigation';

import { findCity } from '@/features/cities/content';
import { CityView } from '@/features/cities/city-view';
import { cityMetadata } from '@/features/cities/metadata';

type SlugParams = { params: Promise<{ slug: string }> };

// Obsah je v kóde (content/); stránka sa renderuje na serveri (root layout číta jazyk).
export async function generateMetadata({ params }: SlugParams) {
  return cityMetadata('cs', (await params).slug);
}

export default async function CityPage({ params }: SlugParams) {
  const city = findCity((await params).slug);
  if (!city) notFound();
  return <CityView city={city} locale="cs" />;
}
