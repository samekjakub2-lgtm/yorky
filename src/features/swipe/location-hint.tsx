'use client';

import { MapPin } from 'lucide-react';
import { useTranslations } from 'next-intl';

/**
 * Nenápadná výzva nad kartami, keď poloha nie je povolená. Karty sa vtedy ukazujú bez
 * vzdialenosti (server bez polohy volajúceho žiadne pásmo nepočíta).
 */
export function LocationHint({
  denied,
  loading,
  onAllow,
}: {
  denied: boolean;
  loading: boolean;
  onAllow: () => void;
}) {
  const t = useTranslations('swipe.noLocation');
  return (
    <div className="bg-surface flex items-center gap-3 rounded-2xl px-3 py-2 text-sm">
      <MapPin aria-hidden className="text-accent size-5 shrink-0" />
      <p className="text-muted min-w-0 flex-1 leading-snug">{denied ? t('denied') : t('body')}</p>
      {denied ? null : (
        <button
          type="button"
          onClick={onAllow}
          disabled={loading}
          aria-busy={loading}
          className="bg-brand text-on-brand flex min-h-11 shrink-0 items-center justify-center rounded-xl px-3 font-semibold disabled:opacity-50">
          {loading ? (
            <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
          ) : (
            t('allow')
          )}
        </button>
      )}
    </div>
  );
}
