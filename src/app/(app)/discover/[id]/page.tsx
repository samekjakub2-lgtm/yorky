import { notFound } from 'next/navigation';

import { PublicProfileView } from '@/features/discovery/public-profile-view';
import { UuidSchema } from '@/lib/action-result';

export default async function PublicProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const parsed = UuidSchema.safeParse((await params).id);
  if (!parsed.success) notFound();
  return <PublicProfileView userId={parsed.data} />;
}
