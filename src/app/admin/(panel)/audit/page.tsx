import { AuditView } from '@/features/admin/audit-view';
import { requireStaffPage } from '@/features/admin/guard';
import { parsePage } from '@/features/admin/schemas';

export default async function AdminAuditPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireStaffPage();
  const params = await searchParams;
  return <AuditView page={parsePage(params.page)} />;
}
