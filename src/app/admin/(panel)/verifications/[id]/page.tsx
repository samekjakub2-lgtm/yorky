import { notFound } from 'next/navigation';

import { requireStaffPage } from '@/features/admin/guard';
import { VerificationDetailView } from '@/features/admin/verification-detail-view';
import { UuidSchema } from '@/lib/action-result';

export default async function AdminVerificationPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireStaffPage();
  const { id } = await params;
  const parsed = UuidSchema.safeParse(id);
  if (!parsed.success) notFound();
  return <VerificationDetailView requestId={parsed.data} />;
}
