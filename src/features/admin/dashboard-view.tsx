import Link from 'next/link';
import { getFormatter, getTranslations } from 'next-intl/server';

import { countPendingVerifications, getDashboardStats } from '@/features/admin/queries';
import { AdminHeading, Card } from '@/features/admin/ui';

export async function DashboardView() {
  const t = await getTranslations('admin.dashboard');
  const format = await getFormatter();
  const [stats, pendingVerifications] = await Promise.all([
    getDashboardStats(),
    countPendingVerifications(),
  ]);
  const underage = Number(stats.open_underage_reports);

  const tiles = [
    { label: t('totalUsers'), value: stats.total_users },
    { label: t('new24h'), value: stats.new_24h },
    { label: t('new7d'), value: stats.new_7d },
    { label: t('active24h'), value: stats.active_24h },
    { label: t('premium'), value: stats.premium_active },
    { label: t('openReports'), value: stats.open_reports, href: '/admin/reports' },
    {
      label: t('pendingVerifications'),
      value: pendingVerifications,
      href: '/admin/verifications',
    },
    { label: t('banned'), value: stats.banned_users },
  ];

  return (
    <>
      <AdminHeading title={t('title')} />
      {underage > 0 ? (
        <Link
          href="/admin/reports"
          className="mb-4 flex min-h-14 flex-wrap items-center justify-between gap-3 rounded-2xl bg-red-600 px-4 py-3 font-semibold text-white">
          <span>{t('underage', { count: underage })}</span>
          <span className="rounded-xl bg-white/20 px-3 py-1 text-sm">{t('underageAction')}</span>
        </Link>
      ) : (
        <p className="text-muted mb-4 text-sm">{t('noUnderage')}</p>
      )}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {tiles.map((tile) => {
          const body = (
            <Card className="h-full">
              <p className="text-muted text-sm">{tile.label}</p>
              <p className="mt-1 text-3xl font-extrabold tabular-nums">
                {format.number(Number(tile.value))}
              </p>
            </Card>
          );
          return tile.href ? (
            <Link key={tile.label} href={tile.href} className="block">
              {body}
            </Link>
          ) : (
            <div key={tile.label}>{body}</div>
          );
        })}
      </div>
    </>
  );
}
