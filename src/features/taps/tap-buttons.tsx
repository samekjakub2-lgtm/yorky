'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { useSendTap } from '@/features/taps/api';
import { TAP_EMOJI, TAP_TYPES, type TapType } from '@/features/taps/schemas';

type TapButtonsProps = {
  userId: string;
  /** Server: či mu môžem práve žmurknúť (1× za 24 h). */
  canTap: boolean;
  /** Krátka správa pre používateľa (odoslané / už si žmurkol / chyba). */
  onNotice: (message: string) => void;
  compact?: boolean;
};

/** Tri tlačidlá žmurknutia (👋 🔥 👀). Po odoslaní sú do 24 h vypnuté. */
export function TapButtons({ userId, canTap, onNotice, compact }: TapButtonsProps) {
  const t = useTranslations('taps');
  const tCommon = useTranslations('common');
  const tap = useSendTap();
  const pending = tap.isPending(userId);
  // Ktoré emoji práve „poskočí“ (n reštartuje animáciu cez key).
  const [pop, setPop] = useState<{ type: TapType; n: number } | null>(null);

  const onTap = async (type: TapType) => {
    setPop((current) => ({ type, n: (current?.n ?? 0) + 1 }));
    try {
      const result = await tap.send({ userId, type });
      onNotice(result === 'cooldown' ? t('cooldown') : t('sent'));
    } catch (e) {
      onNotice(
        e instanceof Error && e.message === 'rate_limited'
          ? tCommon('errors.rateLimited')
          : t('errors.failed'),
      );
    }
  };

  return (
    <div
      role="group"
      aria-label={canTap ? t('groupLabel') : t('alreadyTapped')}
      className="flex gap-1.5">
      {TAP_TYPES.map((type) => (
        <button
          key={type}
          type="button"
          disabled={!canTap || pending}
          onClick={() => void onTap(type)}
          aria-label={t(`send.${type}`)}
          title={t(`types.${type}`)}
          className={`flex shrink-0 items-center justify-center rounded-2xl text-xl transition-opacity active:opacity-70 disabled:opacity-40 ${
            compact ? 'bg-background size-11' : 'bg-surface size-12 shadow-lg'
          }`}>
          <span
            aria-hidden
            key={pop?.type === type ? pop.n : 0}
            className={pop?.type === type ? 'animate-tap-pop inline-block' : 'inline-block'}>
            {TAP_EMOJI[type]}
          </span>
        </button>
      ))}
    </div>
  );
}
