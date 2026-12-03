'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useFormatter, useTranslations } from 'next-intl';
import { useEffect } from 'react';

import { BottomSheet } from '@/components/bottom-sheet';
import { Button } from '@/components/button';
import { premiumKeys, useMarkPremiumNoticeSeen, usePremiumDetails } from '@/features/premium/api';

/**
 * Upozornenie po ručnom udelení prémia adminom: dátum konca + správa od admina.
 * Ukáže sa raz (do ďalšieho udelenia); push notifikácia obsahuje iba typ udalosti.
 */
export function PremiumNotice() {
  const t = useTranslations('premium.notice');
  const format = useFormatter();
  const queryClient = useQueryClient();
  const details = usePremiumDetails();
  const markSeen = useMarkPremiumNoticeSeen();
  const data = details.data;
  const open = !!data?.isPremium && data.noticeUnseen && !markSeen.isPending && !markSeen.isSuccess;

  // Prémiové funkcie sa majú odomknúť hneď, nie až po ďalšom načítaní stavu.
  useEffect(() => {
    if (open) void queryClient.invalidateQueries({ queryKey: premiumKeys.status, exact: true });
  }, [open, queryClient]);

  if (!data) return null;
  const close = () => {
    if (!markSeen.isPending && !markSeen.isSuccess) markSeen.mutate();
  };

  return (
    <BottomSheet
      open={open}
      title={t('title')}
      closeLabel={t('close')}
      onClose={close}
      footer={<Button onClick={close}>{t('confirm')}</Button>}>
      <div className="flex flex-col gap-4 pb-2">
        <p>
          {data.expiresAt
            ? t('activeUntil', {
                date: format.dateTime(new Date(data.expiresAt), { dateStyle: 'long' }),
              })
            : t('active')}
        </p>
        {data.adminMessage ? (
          <figure className="bg-surface flex flex-col gap-1 rounded-2xl px-4 py-3">
            <figcaption className="text-muted text-xs font-medium">{t('messageFrom')}</figcaption>
            <blockquote className="break-words whitespace-pre-line">{data.adminMessage}</blockquote>
          </figure>
        ) : null}
      </div>
    </BottomSheet>
  );
}
