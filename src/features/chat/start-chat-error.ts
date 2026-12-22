'use client';

import { useTranslations } from 'next-intl';

/** Text chyby pri otváraní chatu: vyčerpaný limit nových chatov má vlastné vysvetlenie. */
export function useStartChatError() {
  const t = useTranslations('chat.errors');
  return (error: unknown, fallback: string): string =>
    error instanceof Error && error.message === 'rate_limited' ? t('newChatLimit') : fallback;
}
