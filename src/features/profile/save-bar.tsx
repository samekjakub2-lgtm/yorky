'use client';

import { Check } from 'lucide-react';
import { useTranslations } from 'next-intl';

import type { DraftStatus } from '@/features/profile/use-profile-draft';

/**
 * Plávajúca lišta „Uložiť zmeny“ nad spodnou navigáciou (desktop: prilepená na spodok stĺpca).
 * Ukáže sa pri každej zmene konceptu; po uložení krátko potvrdí „Zmeny uložené“.
 */
export function SaveBar({
  isDirty,
  status,
  saving,
  onSave,
  onDiscard,
}: {
  isDirty: boolean;
  status: DraftStatus;
  saving: boolean;
  onSave: () => void;
  onDiscard: () => void;
}) {
  const t = useTranslations('profile.saveBar');
  const tCommon = useTranslations('common');
  const visible = isDirty || saving || status === 'saved';
  const message =
    status === 'invalid'
      ? t('invalid')
      : status === 'failed'
        ? tCommon('errors.generic')
        : t('unsaved');

  return (
    <div
      className={`pointer-events-none fixed inset-x-0 bottom-[calc(var(--bottom-nav)+env(safe-area-inset-bottom)+0.5rem)] z-20 px-3 md:sticky md:inset-x-auto md:bottom-4 md:px-0 ${
        visible ? '' : 'invisible'
      }`}>
      <div
        role="status"
        aria-live="polite"
        // Ťuknutie nesmie vziať fokus rozpísanému poľu: vrátila by sa spodná lišta, tlačidlo by
        // uskočilo spod prsta a prvé „Uložiť zmeny“ by sa stratilo.
        onMouseDown={(event) => event.preventDefault()}
        className="pointer-events-auto mx-auto flex max-w-md items-center gap-2 rounded-2xl bg-[var(--night)] p-2 pl-4 text-white shadow-2xl ring-1 ring-white/10 md:max-w-none">
        {status === 'saved' && !isDirty ? (
          <p className="flex min-h-11 flex-1 items-center gap-2 text-sm font-semibold text-emerald-300">
            <Check aria-hidden className="size-5" />
            {t('saved')}
          </p>
        ) : visible ? (
          <>
            <p
              className={`min-w-0 flex-1 text-sm leading-tight font-semibold ${
                status === 'invalid' || status === 'failed' ? 'text-red-300' : 'text-white/85'
              }`}>
              {message}
            </p>
            <button
              type="button"
              onClick={onDiscard}
              disabled={saving}
              className="min-h-11 shrink-0 rounded-xl px-3 text-sm font-semibold text-white/80 disabled:opacity-50">
              {t('discard')}
            </button>
            <button
              type="button"
              onClick={onSave}
              disabled={saving}
              aria-busy={saving}
              className="bg-brand text-on-brand min-h-11 shrink-0 rounded-xl px-4 text-sm font-bold disabled:opacity-70">
              {saving ? t('saving') : t('save')}
            </button>
          </>
        ) : null}
      </div>
    </div>
  );
}
