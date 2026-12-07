import Link from 'next/link';
import { getFormatter, getTranslations } from 'next-intl/server';

import { DATE } from '@/features/admin/format';
import { listUsers } from '@/features/admin/queries';
import { USER_FILTERS, type UserFilter } from '@/features/admin/schemas';
import { AdminHeading, Badge, Pager } from '@/features/admin/ui';
import { UserSearch } from '@/features/admin/user-search';

const COLUMNS = 'md:grid-cols-[minmax(0,1.4fr)_minmax(0,1.2fr)_minmax(0,1fr)_8rem]';

/** Zoznam účtov s filtrami a stránkovaním; nad ním hľadanie (POST, mimo URL). */
export async function UsersView({ filter, page }: { filter: UserFilter; page: number }) {
  const t = await getTranslations('admin');
  const format = await getFormatter();
  const { rows, hasMore } = await listUsers(filter, page);

  return (
    <>
      <AdminHeading title={t('users.title')} />
      <section className="mb-8">
        <UserSearch />
      </section>

      <h2 className="mb-3 text-lg font-bold">{t('users.listTitle')}</h2>
      <nav aria-label={t('users.filtersLabel')} className="-mx-4 mb-4 overflow-x-auto px-4">
        <ul className="flex gap-2">
          {USER_FILTERS.map((f) => (
            <li key={f} className="shrink-0">
              <Link
                href={`/admin/users?filter=${f}`}
                aria-current={f === filter ? 'page' : undefined}
                className={`flex min-h-11 items-center rounded-xl px-4 text-sm font-semibold whitespace-nowrap ${
                  f === filter ? 'bg-brand text-on-brand' : 'bg-surface'
                }`}>
                {t(`users.filters.${f}`)}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <p className="text-muted mb-4 text-sm">{t('users.listHint')}</p>

      {rows.length === 0 ? (
        <p className="text-muted">{t('users.listEmpty')}</p>
      ) : (
        <div className="flex flex-col gap-2">
          <div className={`text-muted hidden gap-3 px-4 text-sm md:grid ${COLUMNS}`}>
            <span>{t('users.colName')}</span>
            <span>{t('users.colEmail')}</span>
            <span>{t('users.colState')}</span>
            <span>{t('users.colCreated')}</span>
          </div>
          <ul className="flex flex-col gap-2">
            {rows.map((u) => (
              <li key={u.id}>
                <Link
                  href={`/admin/users/${u.id}`}
                  className={`bg-surface grid min-h-14 gap-1 rounded-2xl px-4 py-3 md:items-center md:gap-3 ${COLUMNS}`}>
                  <span className="font-semibold break-words">
                    {u.display_name
                      ? t('reports.nameAge', { name: u.display_name, age: u.age ?? '' })
                      : t('reports.noName')}
                  </span>
                  <span className="text-muted text-sm break-all">{u.email_masked ?? ''}</span>
                  <span className="flex flex-wrap gap-1">
                    {u.is_banned ? <Badge tone="danger">{t('users.banned')}</Badge> : null}
                    {u.is_premium ? <Badge tone="accent">{t('users.premium')}</Badge> : null}
                    {u.is_verified ? <Badge>{t('users.verified')}</Badge> : null}
                    {u.has_profile ? null : <Badge>{t('users.noProfile')}</Badge>}
                  </span>
                  <span className="text-muted text-sm tabular-nums">
                    {format.dateTime(new Date(u.created_at), DATE)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
      <Pager
        basePath="/admin/users"
        page={page}
        hasMore={hasMore}
        params={{ filter }}
        labels={{
          prev: t('pagination.prev'),
          next: t('pagination.next'),
          page: t('pagination.page', { page }),
        }}
      />
    </>
  );
}
