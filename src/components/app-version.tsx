import { getTranslations } from 'next-intl/server';

import { APP_VERSION } from '@/config/app-version';

/** Nenápadná verzia aplikácie – iba na prihlasovacej stránke a na konci vlastného profilu. */
export async function AppVersion({ className = '' }: { className?: string }) {
  const t = await getTranslations('common');
  return (
    <p
      className={`text-muted/70 py-2 text-center text-[10px] leading-none select-none ${className}`}>
      {t('version', { version: APP_VERSION })}
    </p>
  );
}
