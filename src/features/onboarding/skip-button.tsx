import { useTranslations } from 'next-intl';

/** „Zatiaľ preskočiť“ – nenápadné, ale s plným dotykovým cieľom. */
export function SkipButton({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) {
  const t = useTranslations('onboarding.steps');
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="text-muted min-h-12 w-full text-sm font-semibold disabled:opacity-50">
      {t('skip')}
    </button>
  );
}
