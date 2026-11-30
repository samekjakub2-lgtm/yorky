'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { useState, useTransition } from 'react';

import { Button } from '@/components/button';
import { REQUIRED_CONSENTS, type ConsentKind } from '@/config/legal';
import { ExportError, useDataExport, useMyConsents } from '@/features/legal/api';
import { LegalLinks } from '@/features/legal/legal-links';
import { deleteMyAccount } from '@/features/profile/actions';

const KINDS = Object.keys(REQUIRED_CONSENTS) as ConsentKind[];

/** Profil → Súkromie a právne: súhlasy, export dát, odvolanie súhlasu (čl. 9), odkazy. */
export function PrivacySection() {
  const t = useTranslations('legal.privacySection');
  const tProfile = useTranslations('profile');
  const format = useFormatter();
  const consents = useMyConsents();
  const exportData = useDataExport();
  const [confirmWithdraw, setConfirmWithdraw] = useState(false);
  const [withdrawFailed, setWithdrawFailed] = useState(false);
  const [pending, startTransition] = useTransition();

  const latest = (kind: ConsentKind) => consents.data?.find((c) => c.kind === kind);

  const exportMessage = exportData.isSuccess
    ? t('exportDone')
    : exportData.error instanceof ExportError && exportData.error.code === 'rate_limited'
      ? t('exportRateLimited')
      : exportData.isError
        ? t('exportFailed')
        : null;

  // Odvolanie súhlasu podľa čl. 9 = zmazanie účtu (bez súhlasu appka nemôže fungovať).
  const onWithdraw = () =>
    startTransition(async () => {
      const result = await deleteMyAccount();
      if (!result.ok) setWithdrawFailed(true);
    });

  return (
    <section aria-labelledby="privacy-title" className="mt-8 flex flex-col gap-4">
      <h2 id="privacy-title" className="text-lg font-semibold">
        {t('title')}
      </h2>

      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold">{t('consentsTitle')}</h3>
        <dl className="flex flex-col gap-1 text-sm">
          {KINDS.map((kind) => {
            const consent = latest(kind);
            return (
              <div key={kind} className="flex flex-wrap justify-between gap-x-4">
                <dt>{t(`kinds.${kind}`)}</dt>
                <dd className="text-muted">
                  {consent
                    ? t('given', {
                        date: format.dateTime(new Date(consent.created_at), {
                          dateStyle: 'medium',
                        }),
                        version: consent.version,
                      })
                    : t('missing')}
                </dd>
              </div>
            );
          })}
        </dl>
      </div>

      <div className="flex flex-col gap-2">
        <Button
          variant="secondary"
          loading={exportData.isPending}
          onClick={() => exportData.mutate()}>
          {t('export')}
        </Button>
        <p className="text-muted text-xs">{t('exportHint')}</p>
        {exportMessage ? (
          <p role="status" className="text-sm">
            {exportMessage}
          </p>
        ) : null}
      </div>

      {confirmWithdraw ? (
        <div
          role="alertdialog"
          aria-labelledby="withdraw-confirm"
          className="bg-surface flex flex-col gap-3 rounded-2xl p-4">
          <p id="withdraw-confirm" className="text-sm">
            {t('withdrawConfirm')}
          </p>
          <Button variant="danger" onClick={onWithdraw} loading={pending}>
            {t('withdrawConfirmButton')}
          </Button>
          {withdrawFailed ? (
            <p role="alert" className="text-sm text-red-600">
              {tProfile('deleteFailed')}
            </p>
          ) : null}
          <Button variant="secondary" onClick={() => setConfirmWithdraw(false)}>
            {tProfile('cancel')}
          </Button>
        </div>
      ) : (
        <Button variant="secondary" onClick={() => setConfirmWithdraw(true)}>
          {t('withdraw')}
        </Button>
      )}

      <LegalLinks className="text-muted" />
    </section>
  );
}
