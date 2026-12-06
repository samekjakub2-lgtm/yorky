import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { PrivacyView } from '@/features/legal/privacy-view';
import { ScreenBackdrop } from '@/components/screen-backdrop';
import { NarrowColumn } from '@/components/narrow-column';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('legal.privacySection');
  return { title: t('title') };
}

export default function PrivacySettingsPage() {
  return (
    <NarrowColumn>
      <ScreenBackdrop variant="settings" />
      <PrivacyView />
    </NarrowColumn>
  );
}
