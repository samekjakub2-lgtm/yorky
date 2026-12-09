import Link from 'next/link';
import { getFormatter, getTranslations } from 'next-intl/server';

import { DATE_TIME } from '@/features/admin/format';
import { ModerationAction } from '@/features/admin/moderation-action';
import { getReport, getReportStory } from '@/features/admin/queries';
import type { StaffRole } from '@/features/admin/roles';
import { AdminHeading, Badge, Card, Field } from '@/features/admin/ui';
import { UserPanel } from '@/features/admin/user-panel';

export async function ReportDetailView({ reportId, role }: { reportId: string; role: StaffRole }) {
  const t = await getTranslations('admin');
  const tReasons = await getTranslations('safety.reasons');
  const format = await getFormatter();
  // Otvorenie prepne nahlásenie na „rieši sa“ a zapíše sa do audit logu (DB).
  const report = await getReport(reportId);
  const story = await getReportStory(reportId);
  const when = (value: string) => format.dateTime(new Date(value), DATE_TIME);
  const isOpen = report.status === 'open' || report.status === 'in_review';
  const underage = report.reason === 'underage';
  const severe = underage || report.reason === 'illegal_content';

  return (
    <>
      <Link href="/admin/reports" className="text-muted inline-flex min-h-11 items-center text-sm">
        {t('report.back')}
      </Link>
      <AdminHeading title={t('report.title')}>
        <Badge tone={isOpen ? 'accent' : 'neutral'}>{t(`status.${report.status}`)}</Badge>
      </AdminHeading>

      {underage && isOpen ? (
        <p role="alert" className="mb-4 rounded-2xl bg-red-600 px-4 py-3 font-semibold text-white">
          {t('report.underageWarning')}
        </p>
      ) : null}

      <div className="mb-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Card>
          <dl className="flex flex-col gap-2">
            <Field label={t('report.reason')}>
              {severe ? (
                <Badge tone="danger">{tReasons(report.reason)}</Badge>
              ) : (
                tReasons(report.reason)
              )}
            </Field>
            <Field label={t('report.details')}>
              <span className="whitespace-pre-line">{report.details ?? t('report.noDetails')}</span>
            </Field>
            <Field label={t('report.reporter')}>
              <Link href={`/admin/users/${report.reporter_id}`} className="underline">
                {report.reporter_name ?? report.reporter_id}
              </Link>
            </Field>
            <Field label={t('report.created')}>{when(report.created_at)}</Field>
            {report.resolved_at ? (
              <Field label={t('report.resolvedAt')}>
                {when(report.resolved_at)}
                {report.resolved_by_name ? ` · ${report.resolved_by_name}` : null}
              </Field>
            ) : null}
            {report.admin_note ? (
              <Field label={t('report.adminNote')}>{report.admin_note}</Field>
            ) : null}
          </dl>
          <p className="mt-3 font-semibold">
            {t('report.totalReports', { count: Number(report.reported_total_reports) })}
          </p>
        </Card>
        {isOpen ? (
          <Card className="flex flex-col gap-3">
            <h2 className="text-lg font-bold">{t('actions.title')}</h2>
            <ModerationAction kind="dismiss" target={{ reportId }} />
            <ModerationAction kind="resolve" target={{ reportId }} />
          </Card>
        ) : null}
      </div>

      {story ? (
        <Card className="mb-4 flex flex-col gap-3 sm:flex-row">
          {story.url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={story.url}
              alt={t('report.storyAlt')}
              referrerPolicy="no-referrer"
              className="aspect-[9/16] w-40 shrink-0 rounded-2xl bg-black object-contain"
            />
          ) : null}
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <h2 className="text-lg font-bold">{t('report.storyTitle')}</h2>
            <dl className="flex flex-col gap-2">
              <Field label={t('report.storyCaption')}>
                {story.caption ?? t('report.storyNoCaption')}
              </Field>
              <Field label={t('report.storyExpires')}>{when(story.expiresAt)}</Field>
              <Field label={t('report.storyViews')}>{story.viewCount}</Field>
            </dl>
            <ModerationAction kind="deleteStory" target={{ storyId: story.id, reportId }} />
          </div>
        </Card>
      ) : null}

      <h2 className="mb-3 text-xl font-bold">{t('report.reportedUser')}</h2>
      <UserPanel userId={report.reported_id} reportId={reportId} role={role} />
    </>
  );
}
