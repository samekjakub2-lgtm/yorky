import { getTranslations } from 'next-intl/server';

import { requireStaffPage } from '@/features/admin/guard';
import { AdminHeading } from '@/features/admin/ui';
import { UserSearch } from '@/features/admin/user-search';

export default async function AdminUsersPage() {
  await requireStaffPage();
  const t = await getTranslations('admin.users');
  return (
    <>
      <AdminHeading title={t('title')} />
      <UserSearch />
    </>
  );
}
