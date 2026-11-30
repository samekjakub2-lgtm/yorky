import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { SITE_URL } from '@/config/legal';
import type { LegalNamespace } from '@/features/legal/legal-document';

/** Právne stránky sú (na rozdiel od zvyšku appky) indexovateľné – kvôli Stripe review. */
export async function legalMetadata(namespace: LegalNamespace, path: string): Promise<Metadata> {
  const t = await getTranslations(namespace);
  return {
    title: t('metaTitle'),
    description: t('metaDescription'),
    alternates: { canonical: `${SITE_URL}${path}` },
    robots: { index: true, follow: true },
  };
}
