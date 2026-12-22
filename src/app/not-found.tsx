import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

import { buttonClassName } from '@/components/button';
import { ErrorScreen } from '@/components/error-screen';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('errorPages');
  return { title: t('notFoundTitle') };
}

/** 404 – rovnaká pre neexistujúcu adresu aj pre interné stránky (nesmú sa dať odlíšiť). */
export default async function NotFound() {
  const t = await getTranslations('errorPages');
  return (
    <ErrorScreen title={t('notFoundTitle')} body={t('notFoundBody')}>
      <Link href="/" className={buttonClassName()}>
        {t('home')}
      </Link>
    </ErrorScreen>
  );
}
