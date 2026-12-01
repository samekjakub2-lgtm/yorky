'use client';

import { ChevronRight, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { VerifiedBadge } from '@/components/verified-badge';
import { useVerificationStatus } from '@/features/verification/api';

/** Odkaz z Profilu na overenie – podnadpis podľa stavu žiadosti. */
export function VerificationCard() {
  const t = useTranslations('verification');
  const status = useVerificationStatus();
  const data = status.data;

  const hint = !data
    ? t('cardHint')
    : data.isVerified
      ? t('cardVerified')
      : data.request?.status === 'pending'
        ? t('cardPending')
        : data.request?.status === 'rejected'
          ? t('cardRejected')
          : t('cardHint');

  return (
    <Link
      href="/profile/overenie"
      className="bg-surface -mt-4 flex min-h-14 items-center gap-3 rounded-2xl px-4 py-3">
      {data?.isVerified ? (
        <VerifiedBadge label={t('badge')} className="mx-0.5" />
      ) : (
        <ShieldCheck aria-hidden className="text-accent size-6 shrink-0" />
      )}
      <span className="flex flex-1 flex-col">
        <span className="font-semibold">
          {data?.isVerified ? t('cardTitleVerified') : t('cardTitle')}
        </span>
        <span className="text-muted text-xs">{hint}</span>
      </span>
      <ChevronRight aria-hidden className="text-muted size-5 shrink-0" />
    </Link>
  );
}
