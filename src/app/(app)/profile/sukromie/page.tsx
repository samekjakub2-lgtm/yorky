import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { PrivacyView } from '@/features/legal/privacy-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('legal.privacySection');
  return { title: t('title') };
}

export default function PrivacySettingsPage() {
  return <PrivacyView />;
}
