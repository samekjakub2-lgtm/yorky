import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { VerifyView } from '@/features/verification/verify-view';
import { ScreenBackdrop } from '@/components/screen-backdrop';
import { NarrowColumn } from '@/components/narrow-column';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('verification');
  return { title: t('title') };
}

export default function VerifyProfilePage() {
  return (
    <NarrowColumn>
      <ScreenBackdrop variant="settings" />
      <VerifyView />
    </NarrowColumn>
  );
}
