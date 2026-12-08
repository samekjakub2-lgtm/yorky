import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { AdminNav } from '@/features/admin/admin-nav';
import { requireStaffPage } from '@/features/admin/guard';
import { countPendingVerifications } from '@/features/admin/queries';

export default async function AdminPanelLayout({ children }: { children: ReactNode }) {
  const session = await requireStaffPage();
  const t = await getTranslations('admin');
  const pendingVerifications = await countPendingVerifications();
  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 md:flex-row md:gap-8 md:px-6">
      <aside className="md:sticky md:top-0 md:h-dvh md:w-52 md:shrink-0 md:py-6">
        <p className="pt-4 text-lg font-extrabold tracking-tight md:pt-0">{t('title')}</p>
        <p className="text-muted mb-3 text-sm">{t(`roles.${session.role}`)}</p>
        <AdminNav pendingVerifications={pendingVerifications} isAdmin={session.role === 'admin'} />
      </aside>
      <main className="min-w-0 flex-1 pb-12 md:py-6">{children}</main>
    </div>
  );
}
