import { LikesView } from '@/features/likes/likes-view';
import { parseLikesTab } from '@/features/likes/tabs';

export default async function LikesPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string | string[] }>;
}) {
  const { tab } = await searchParams;
  return <LikesView initialTab={parseLikesTab(tab)} />;
}
