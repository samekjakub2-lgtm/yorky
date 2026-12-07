import { requireStaffPage } from '@/features/admin/guard';
import { parsePage, UserFilterSchema } from '@/features/admin/schemas';
import { UsersView } from '@/features/admin/users-view';

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireStaffPage();
  const params = await searchParams;
  const filter = UserFilterSchema.catch('all').parse(params.filter);
  return <UsersView filter={filter} page={parsePage(params.page)} />;
}
