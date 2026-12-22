'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { Button, buttonClassName } from '@/components/button';
import { ErrorScreen } from '@/components/error-screen';

/** Neočakávaná chyba obrazovky. Chybu zámerne nevypisujeme ani nelogujeme (môže niesť osobné údaje). */
export function ErrorView({ retry }: { retry: () => void }) {
  const t = useTranslations('errorPages');
  const tCommon = useTranslations('common');
  return (
    <ErrorScreen title={t('errorTitle')} body={t('errorBody')}>
      <Button onClick={() => retry()}>{tCommon('retry')}</Button>
      <Link href="/" className={buttonClassName('secondary')}>
        {t('home')}
      </Link>
    </ErrorScreen>
  );
}
