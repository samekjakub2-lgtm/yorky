import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

import { AlbumDetailView } from '@/features/albums/album-detail-view';
import { UuidSchema } from '@/lib/action-result';
import { ScreenBackdrop } from '@/components/screen-backdrop';
import { NarrowColumn } from '@/components/narrow-column';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('albums');
  return { title: t('title') };
}

export default async function AlbumPage({ params }: { params: Promise<{ id: string }> }) {
  const parsed = UuidSchema.safeParse((await params).id);
  if (!parsed.success) notFound();
  return (
    <NarrowColumn>
      <ScreenBackdrop variant="settings" />
      <AlbumDetailView albumId={parsed.data} />
    </NarrowColumn>
  );
}
