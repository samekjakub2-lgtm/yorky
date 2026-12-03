'use client';

import { Crown } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';

import { usePremiumDetails } from '@/features/premium/api';

/** Karta v Profile: či je prémium aktívne, dokedy a správa od admina pri ručnom udelení. */
export function PremiumCard() {
  const t = useTranslations('premium.card');
  const format = useFormatter();
  const details = usePremiumDetails();
  const data = details.data;
  if (!data) return null;

  const until = data.expiresAt
    ? format.dateTime(new Date(data.expiresAt), { dateStyle: 'long' })
    : null;
  const hint = !data.isPremium
    ? t('inactive')
    : until
      ? t('activeUntil', { date: until })
      : t('active');

  return (
    <section
      aria-labelledby="premium-card-title"
      className="bg-surface -mt-4 flex flex-col gap-2 rounded-2xl px-4 py-3">
      <div className="flex min-h-8 items-center gap-3">
        <Crown
          aria-hidden
          className={`size-6 shrink-0 ${data.isPremium ? 'text-accent' : 'text-muted'}`}
        />
        <span className="flex flex-1 flex-col">
          <span id="premium-card-title" className="font-semibold">
            {data.isPremium ? t('titleActive') : t('title')}
          </span>
          <span className="text-muted text-xs">{hint}</span>
        </span>
      </div>
      {data.isPremium && data.adminMessage ? (
        <figure className="flex flex-col gap-1 border-t border-black/5 pt-2 dark:border-white/10">
          <figcaption className="text-muted text-xs font-medium">{t('messageFrom')}</figcaption>
          <blockquote className="text-sm break-words whitespace-pre-line">
            {data.adminMessage}
          </blockquote>
        </figure>
      ) : null}
    </section>
  );
}
