'use client';

import './globals.css';

import { useSyncExternalStore } from 'react';

import { Button } from '@/components/button';
import { ErrorScreen } from '@/components/error-screen';
import { DEFAULT_THEME } from '@/features/theme/theme';
import { defaultLocale, type Locale, localeFromAcceptLanguage } from '@/i18n/config';

import texts from '../../messages/global-error.json';

const subscribe = () => () => undefined;
const readLocale = (): Locale =>
  localeFromAcceptLanguage(navigator.languages.join(',')) ?? defaultLocale;

/**
 * Zlyhal koreňový layout, takže next-intl ani téma nie sú k dispozícii (cookies sú httpOnly):
 * texty sú v malom súbore messages/global-error.json (celé preklady by sa inak sťahovali
 * na každej stránke), jazyk je podľa prehliadača a vzhľad predvolený.
 */
export default function GlobalError({ retry }: { retry: () => void }) {
  const locale = useSyncExternalStore(subscribe, readLocale, () => defaultLocale);
  const t = texts[locale];
  return (
    <html lang={locale} className={DEFAULT_THEME}>
      <body className="min-h-dvh antialiased">
        <title>{t.errorTitle}</title>
        <ErrorScreen title={t.errorTitle} body={t.errorBody}>
          <Button onClick={() => retry()}>{t.retry}</Button>
        </ErrorScreen>
      </body>
    </html>
  );
}
