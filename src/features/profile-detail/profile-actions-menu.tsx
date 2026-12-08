'use client';

import { Ban, Ellipsis, Flag } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { BottomSheet } from '@/components/bottom-sheet';
import { Button } from '@/components/button';
import { REPORT_REASONS, useBlockUser, useReportUser } from '@/features/safety/api';

type Mode = 'menu' | 'report' | 'block';

/**
 * Kontextové menu (•••) v hlavičke detailu: Nahlásiť (→ dôvod) a Blokovať (→ potvrdenie).
 * Volajúci rozhodne, čo po bloku/nahlásení (odchod z profilu, zmiznutie karty…).
 */
export function ProfileActionsMenu({
  userId,
  name,
  onBlocked,
  onReported,
}: {
  userId: string;
  name: string;
  onBlocked: () => void;
  onReported: () => void;
}) {
  const t = useTranslations('profileDetail.menu');
  const tProfile = useTranslations('discovery.profile');
  const tSafety = useTranslations('safety');
  const tCommon = useTranslations('common');
  const block = useBlockUser();
  const report = useReportUser();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<Mode>('menu');
  const [error, setError] = useState(false);

  const close = () => {
    setOpen(false);
    setMode('menu');
    setError(false);
  };

  const onBlock = async () => {
    try {
      await block.mutateAsync(userId);
      close();
      onBlocked();
    } catch {
      setError(true);
    }
  };

  const onReport = async (reason: (typeof REPORT_REASONS)[number]) => {
    try {
      await report.mutateAsync({ reportedId: userId, reason });
      close();
      onReported();
    } catch {
      setError(true);
    }
  };

  const title =
    mode === 'report' ? tProfile('reportTitle') : mode === 'block' ? tSafety('block') : t('title');

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-label={t('open', { name })}
        className="text-muted -mt-1 -mr-1 flex size-11 shrink-0 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]">
        <Ellipsis aria-hidden className="size-6" />
      </button>
      <BottomSheet open={open} title={title} closeLabel={tCommon('close')} onClose={close}>
        <div className="flex flex-col gap-2 pb-2">
          {mode === 'menu' ? (
            <>
              <button
                type="button"
                onClick={() => setMode('report')}
                className="bg-surface flex min-h-12 items-center gap-3 rounded-2xl px-4 text-left font-semibold">
                <Flag aria-hidden className="text-muted size-5" />
                {tSafety('report')}
              </button>
              <button
                type="button"
                onClick={() => setMode('block')}
                className="bg-surface flex min-h-12 items-center gap-3 rounded-2xl px-4 text-left font-semibold text-red-600">
                <Ban aria-hidden className="size-5" />
                {tSafety('block')}
              </button>
            </>
          ) : mode === 'report' ? (
            <>
              {REPORT_REASONS.map((reason) => (
                <Button
                  key={reason}
                  variant="secondary"
                  disabled={report.isPending}
                  onClick={() => void onReport(reason)}>
                  {tSafety(`reasons.${reason}`)}
                </Button>
              ))}
              <Button variant="secondary" onClick={() => setMode('menu')}>
                {tCommon('cancel')}
              </Button>
            </>
          ) : (
            <>
              <p className="text-sm">{tProfile('blockConfirm', { name })}</p>
              <Button variant="danger" loading={block.isPending} onClick={() => void onBlock()}>
                {tSafety('block')}
              </Button>
              <Button variant="secondary" onClick={() => setMode('menu')}>
                {tCommon('cancel')}
              </Button>
            </>
          )}
          {error ? (
            <p role="alert" className="text-sm font-semibold text-red-600">
              {tCommon('errors.generic')}
            </p>
          ) : null}
        </div>
      </BottomSheet>
    </>
  );
}
