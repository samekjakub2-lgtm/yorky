import Link from 'next/link';
import { getFormatter, getTranslations } from 'next-intl/server';

import { DATE_TIME } from '@/features/admin/format';
import { listVerifications } from '@/features/admin/queries';
import { AdminHeading, Pager } from '@/features/admin/ui';
import { GESTURE_EMOJI, parseGesture } from '@/features/verification/schemas';

/** Fronta žiadostí o overenie – najstaršie prvé. */
export async function VerificationsView({ page }: { page: number }) {
  const t = await getTranslations('admin');
  const tGestures = await getTranslations('verification.gestures');
  const format = await getFormatter();
  const { rows, hasMore } = await listVerifications(page);

  return (
    <>
      <AdminHeading title={t('verifications.title')} />
      <p className="text-muted mb-4 text-sm">{t('verifications.intro')}</p>
      {rows.length === 0 ? (
        <p className="text-muted">{t('verifications.empty')}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {rows.map((r) => {
            const gesture = parseGesture(r.gesture_code);
            return (
              <li key={r.id}>
                <Link
                  href={`/admin/verifications/${r.id}`}
                  className="bg-surface grid min-h-14 gap-1 rounded-2xl px-4 py-3 md:grid-cols-[minmax(0,1.5fr)_minmax(0,1.2fr)_8rem_10rem] md:items-center md:gap-3">
                  <span className="font-semibold">
                    {t('reports.nameAge', { name: r.display_name, age: r.age })}
                  </span>
                  <span>
                    {gesture ? `${GESTURE_EMOJI[gesture]} ${tGestures(`${gesture}.title`)}` : null}
                  </span>
                  <span className="text-muted text-sm">
                    {t('verifications.photoCount', { count: Number(r.photo_count) })}
                  </span>
                  <span className="text-muted text-sm">
                    {format.dateTime(new Date(r.created_at), DATE_TIME)}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      <Pager
        basePath="/admin/verifications"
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
