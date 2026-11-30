import { notFound } from 'next/navigation';

import { requireStaffPage } from '@/features/admin/guard';
import { ReportDetailView } from '@/features/admin/report-detail-view';
import { UuidSchema } from '@/lib/action-result';

export default async function AdminReportPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireStaffPage();
  const { id } = await params;
  const parsed = UuidSchema.safeParse(id);
  if (!parsed.success) notFound();
  return <ReportDetailView reportId={parsed.data} role={session.role} />;
}
