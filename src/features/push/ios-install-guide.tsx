'use client';

import { House, type LucideIcon, Share, SquarePlus } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { BottomSheet } from '@/components/bottom-sheet';
import { Button } from '@/components/button';

const STEPS: readonly {
  Icon: LucideIcon;
  title: `step${1 | 2 | 3}Title`;
  body: `step${1 | 2 | 3}Body`;
}[] = [
  { Icon: Share, title: 'step1Title', body: 'step1Body' },
  { Icon: SquarePlus, title: 'step2Title', body: 'step2Body' },
  { Icon: House, title: 'step3Title', body: 'step3Body' },
];

/** Návod pre iPhone a iPad: upozornenia tam fungujú iba v appke pridanej na plochu (iOS 16.4+). */
export function IosInstallGuide({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useTranslations('push.guide');
  return (
    <BottomSheet
      open={open}
      title={t('title')}
      closeLabel={t('close')}
      onClose={onClose}
      footer={<Button onClick={onClose}>{t('close')}</Button>}>
      <p className="text-muted mb-4 text-sm">{t('intro')}</p>
      <ol className="flex flex-col gap-4">
        {STEPS.map(({ Icon, title, body }, index) => (
          <li key={title} className="flex items-start gap-3">
            <span
              aria-hidden
              className="bg-accent-soft text-accent relative flex size-12 shrink-0 items-center justify-center rounded-2xl">
              <Icon className="size-6" />
              <span className="bg-brand text-on-brand absolute -top-1.5 -left-1.5 flex size-5 items-center justify-center rounded-full text-xs font-bold">
                {index + 1}
              </span>
            </span>
            <span className="flex flex-col gap-0.5">
              <span className="font-semibold">{t(title)}</span>
              <span className="text-muted text-sm">{t(body)}</span>
            </span>
          </li>
        ))}
      </ol>
      <p className="text-muted mt-4 text-xs">{t('browserNote')}</p>
    </BottomSheet>
  );
}
