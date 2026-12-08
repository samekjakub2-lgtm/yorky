import Link from 'next/link';
import { getFormatter, getTranslations } from 'next-intl/server';

import { DATE_TIME_SHORT } from '@/features/admin/format';
import { listAudit } from '@/features/admin/queries';
import { AdminHeading, Pager } from '@/features/admin/ui';

const KNOWN_ACTIONS = [
  'report_open',
  'report_in_review',
  'report_resolved',
  'report_dismissed',
  'photo_delete',
  'user_ban',
  'user_unban',
  'user_wipe',
  'user_view',
  'user_search',
  'user_list',
  'premium_grant',
  'premium_revoke',
  'status_clear',
  'profile_option_create',
  'profile_option_rename',
  'profile_option_hide',
  'profile_option_show',
  'profile_option_move',
  'profile_option_delete',
] as const;
type KnownAction = (typeof KNOWN_ACTIONS)[number];

function isKnownAction(value: string): value is KnownAction {
  return (KNOWN_ACTIONS as readonly string[]).includes(value);
}

export async function AuditView({ page }: { page: number }) {
  const t = await getTranslations('admin');
  const format = await getFormatter();
  const { rows, hasMore } = await listAudit(page);

  return (
    <>
      <AdminHeading title={t('audit.title')} />
      <p className="text-muted mb-4 text-sm">{t('audit.intro')}</p>
      {rows.length === 0 ? (
        <p className="text-muted">{t('audit.empty')}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[40rem] border-separate border-spacing-y-1 text-sm">
            <thead className="text-muted text-left">
              <tr>
                <th className="px-3 py-2 font-medium">{t('audit.when')}</th>
                <th className="px-3 py-2 font-medium">{t('audit.who')}</th>
                <th className="px-3 py-2 font-medium">{t('audit.action')}</th>
                <th className="px-3 py-2 font-medium">{t('audit.target')}</th>
                <th className="px-3 py-2 font-medium">{t('audit.reason')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="bg-surface">
                  <td className="rounded-l-xl px-3 py-2 whitespace-nowrap tabular-nums">
                    {format.dateTime(new Date(row.created_at), DATE_TIME_SHORT)}
                  </td>
                  <td className="px-3 py-2">{row.admin_name ?? t('audit.deletedAccount')}</td>
                  <td className="px-3 py-2 font-semibold">
                    {isKnownAction(row.action)
                      ? t(`audit.actions.${row.action}`)
                      : t('audit.actions.other')}
                  </td>
                  <td className="px-3 py-2">
                    {row.target_user_id ? (
                      row.target_name ? (
                        <Link href={`/admin/users/${row.target_user_id}`} className="underline">
                          {row.target_name}
                        </Link>
                      ) : (
                        <span className="text-muted">{t('audit.deletedAccount')}</span>
                      )
                    ) : null}
                  </td>
                  <td className="rounded-r-xl px-3 py-2 break-words">{row.reason ?? ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pager
        basePath="/admin/audit"
        page={page}
        hasMore={hasMore}
        labels={{
          prev: t('pagination.prev'),
          next: t('pagination.next'),
          page: t('pagination.page', { page }),
        }}
      />
    </>
  );
}
