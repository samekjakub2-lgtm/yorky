import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

import { requireStaffPage } from '@/features/admin/guard';
import { AdminHeading } from '@/features/admin/ui';
import { UserPanel } from '@/features/admin/user-panel';
import { UuidSchema } from '@/lib/action-result';

export default async function AdminUserPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireStaffPage();
  const { id } = await params;
  const parsed = UuidSchema.safeParse(id);
  if (!parsed.success) notFound();
  const t = await getTranslations('admin.user');
  return (
    <>
      <Link href="/admin/users" className="text-muted inline-flex min-h-11 items-center text-sm">
        {t('back')}
      </Link>
      <AdminHeading title={t('title')} />
      <UserPanel userId={parsed.data} role={session.role} />
    </>
  );
}
