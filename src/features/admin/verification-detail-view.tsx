import Link from 'next/link';
import { getFormatter, getTranslations } from 'next-intl/server';

import { Photo } from '@/components/photo';
import { DATE_TIME } from '@/features/admin/format';
import { getVerification } from '@/features/admin/queries';
import { AdminHeading, Badge, Card } from '@/features/admin/ui';
import { VerificationDecision } from '@/features/admin/verification-decision';
import { GESTURE_EMOJI, parseGesture } from '@/features/verification/schemas';

/**
 * Profilové fotky | požadované gesto | overovacia selfie. Selfie aj fotky sú podpísané URL
 * na 60 s (otvorenie je v audit logu); po rozhodnutí sa selfie hneď zmaže.
 */
export async function VerificationDetailView({ requestId }: { requestId: string }) {
  const t = await getTranslations('admin');
  const tGestures = await getTranslations('verification.gestures');
  const format = await getFormatter();
  const v = await getVerification(requestId);
  const gesture = parseGesture(v.gestureCode);
  const pending = v.status === 'pending';

  return (
    <>
      <Link
        href="/admin/verifications"
        className="text-muted inline-flex min-h-11 items-center text-sm">
        {t('verifications.back')}
      </Link>
      <AdminHeading title={t('reports.nameAge', { name: v.displayName, age: v.age ?? 0 })}>
        <Badge tone={pending ? 'accent' : 'neutral'}>
          {t(`verifications.status.${pending ? 'pending' : 'closed'}`)}
        </Badge>
      </AdminHeading>
      <p className="text-muted mb-4 text-sm">
        {t('verifications.created', { date: format.dateTime(new Date(v.createdAt), DATE_TIME) })}
        {' · '}
        <Link href={`/admin/users/${v.userId}`} className="underline">
          {t('verifications.userDetail')}
        </Link>
      </p>

      {v.signingUnavailable ? (
        <p
          role="alert"
          className="mb-4 rounded-2xl bg-red-50 p-4 text-sm text-red-900 dark:bg-red-950 dark:text-red-100">
          {t('verifications.signingUnavailable')}
        </p>
      ) : null}

      <div className="mb-4 grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,0.8fr)_minmax(0,1fr)]">
        <Card>
          <h2 className="mb-3 text-lg font-bold">{t('verifications.profilePhotos')}</h2>
          {v.photoUrls.length === 0 ? (
            <p className="text-muted">{t('user.noPhotos')}</p>
          ) : (
            <ul className="grid grid-cols-2 gap-2">
              {v.photoUrls.map((url, i) => (
                <li key={i} className="bg-background aspect-[3/4] overflow-hidden rounded-xl">
                  {url ? (
                    <Photo src={url} alt={t('user.photoAlt', { position: i + 1 })} />
                  ) : (
                    <p className="text-muted p-2 text-xs">{t('user.photoExpired')}</p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card className="flex flex-col items-center justify-center gap-2 text-center">
          <h2 className="text-muted text-sm font-semibold">{t('verifications.gesture')}</h2>
          {gesture ? (
            <>
              <span aria-hidden className="text-6xl leading-none">
                {GESTURE_EMOJI[gesture]}
              </span>
              <p className="text-xl font-bold">{tGestures(`${gesture}.title`)}</p>
              <p className="text-muted text-sm">{tGestures(`${gesture}.hint`)}</p>
            </>
          ) : null}
        </Card>
        <Card>
          <h2 className="mb-3 text-lg font-bold">{t('verifications.selfie')}</h2>
          {v.selfieUrl ? (
            <div className="bg-background aspect-[3/4] overflow-hidden rounded-xl">
              <Photo src={v.selfieUrl} alt={t('verifications.selfieAlt')} />
            </div>
          ) : (
            <p className="text-muted">
              {pending ? t('verifications.selfieExpired') : t('verifications.selfieDeleted')}
            </p>
          )}
          <p className="text-muted mt-2 text-xs">{t('verifications.selfieNote')}</p>
        </Card>
      </div>

      {pending ? <VerificationDecision requestId={v.id} /> : null}
    </>
  );
}
