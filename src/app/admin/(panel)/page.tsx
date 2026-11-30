import { DashboardView } from '@/features/admin/dashboard-view';
import { requireStaffPage } from '@/features/admin/guard';

export default async function AdminDashboardPage() {
  await requireStaffPage();
  return <DashboardView />;
}
