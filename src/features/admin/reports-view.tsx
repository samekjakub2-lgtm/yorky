import Link from 'next/link';
import { getFormatter, getTranslations } from 'next-intl/server';

import { DATE_TIME } from '@/features/admin/format';
import { listReports } from '@/features/admin/queries';
import { REPORT_STATUSES, type ReportStatus } from '@/features/admin/schemas';
import { AdminHeading, Badge, Pager } from '@/features/admin/ui';

/** Moderačná fronta: „neplnoletá osoba“ vždy hore, potom najstaršie (radí databáza). */
export async function ReportsView({ status, page }: { status: ReportStatus; page: number }) {
  const t = await getTranslations('admin');
  const tReasons = await getTranslations('safety.reasons');
  const format = await getFormatter();
  const { rows, hasMore } = await listReports(status, page);
  const closed = status === 'resolved' || status === 'dismissed';

  return (
    <>
      <AdminHeading title={t('reports.title')} />
      <nav aria-label={t('reports.tabsLabel')} className="-mx-4 mb-4 overflow-x-auto px-4">
        <ul className="flex gap-2">
          {REPORT_STATUSES.map((s) => (
            <li key={s} className="shrink-0">
              <Link
                href={`/admin/reports?status=${s}`}
                aria-current={s === status ? 'page' : undefined}
                className={`flex min-h-11 items-center rounded-xl px-4 text-sm font-semibold whitespace-nowrap ${
                  s === status ? 'bg-brand text-on-brand' : 'bg-surface'
                }`}>
                {t(`status.${s}`)}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {rows.length === 0 ? (
        <p className="text-muted">{t('reports.empty')}</p>
      ) : (
        <div className="flex flex-col gap-2">
          <div className="text-muted hidden grid-cols-[minmax(0,1.2fr)_minmax(0,1.5fr)_8rem_10rem] gap-3 px-4 text-sm md:grid">
            <span>{t('reports.reason')}</span>
            <span>{t('reports.user')}</span>
            <span>{t('reports.count')}</span>
            <span>{closed ? t('reports.resolved') : t('reports.created')}</span>
          </div>
          <ul className="flex flex-col gap-2">
            {rows.map((r) => {
              const underage = r.reason === 'underage';
              const when = closed && r.resolved_at ? r.resolved_at : r.created_at;
              return (
                <li key={r.id}>
                  <Link
                    href={`/admin/reports/${r.id}`}
                    className={`grid min-h-14 gap-1 rounded-2xl px-4 py-3 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1.5fr)_8rem_10rem] md:items-center md:gap-3 ${
                      underage && !closed ? 'bg-red-600/15 ring-2 ring-red-600' : 'bg-surface'
                    }`}>
                    <span className="font-semibold">
                      {underage ? (
                        <Badge tone="danger">{tReasons(r.reason)}</Badge>
                      ) : (
                        tReasons(r.reason)
                      )}
                    </span>
                    <span className="flex flex-wrap items-center gap-2">
                      {r.reported_name
                        ? t('reports.nameAge', { name: r.reported_name, age: r.reported_age })
                        : t('reports.noName')}
                      {r.reported_is_banned ? <Badge>{t('reports.banned')}</Badge> : null}
                    </span>
                    <span className="text-muted text-sm">
                      {t('reports.countShort', { count: Number(r.reported_total_reports) })}
                    </span>
                    <span className="text-muted text-sm">
                      {format.dateTime(new Date(when), DATE_TIME)}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      <Pager
        basePath="/admin/reports"
        page={page}
        hasMore={hasMore}
        params={{ status }}
        labels={{
          prev: t('pagination.prev'),
          next: t('pagination.next'),
          page: t('pagination.page', { page }),
        }}
      />
    </>
  );
}
