import { requireStaffPage } from '@/features/admin/guard';
import { ReportsView } from '@/features/admin/reports-view';
import { parsePage, ReportStatusSchema } from '@/features/admin/schemas';

export default async function AdminReportsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireStaffPage();
  const params = await searchParams;
  const status = ReportStatusSchema.catch('open').parse(params.status);
  return <ReportsView status={status} page={parsePage(params.page)} />;
}
