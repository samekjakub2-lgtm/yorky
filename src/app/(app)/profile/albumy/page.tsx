import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { AlbumsView } from '@/features/albums/albums-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('albums');
  return { title: t('title') };
}

export default function AlbumsPage() {
  return <AlbumsView />;
}
