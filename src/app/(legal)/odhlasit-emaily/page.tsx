import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { UnsubscribeView } from '@/features/email/unsubscribe-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('emailUnsubscribe');
  return { title: t('metaTitle') };
}

/** Odkaz z pätičky e-mailu o neprečítanej správe – funguje bez prihlásenia. */
export default function UnsubscribePage() {
  return (
    <div className="mx-auto max-w-md">
      <UnsubscribeView />
    </div>
  );
}
