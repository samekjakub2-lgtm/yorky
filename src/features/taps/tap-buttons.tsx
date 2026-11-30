'use client';

import { useTranslations } from 'next-intl';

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

  const onTap = async (type: TapType) => {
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
          <span aria-hidden>{TAP_EMOJI[type]}</span>
        </button>
      ))}
    </div>
  );
}
