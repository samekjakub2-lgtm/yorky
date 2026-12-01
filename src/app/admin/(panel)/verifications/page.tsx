import { requireStaffPage } from '@/features/admin/guard';
import { parsePage } from '@/features/admin/schemas';
import { VerificationsView } from '@/features/admin/verifications-view';

export default async function AdminVerificationsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireStaffPage();
  const params = await searchParams;
  return <VerificationsView page={parsePage(params.page)} />;
}
