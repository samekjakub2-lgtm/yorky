import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { BlockedUsersView } from '@/features/safety/blocked-users-view';
import { ScreenBackdrop } from '@/components/screen-backdrop';
import { NarrowColumn } from '@/components/narrow-column';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('safety.blocked');
  return { title: t('title') };
}

export default function BlockedUsersPage() {
  return (
    <NarrowColumn>
      <ScreenBackdrop variant="settings" />
      <BlockedUsersView />
    </NarrowColumn>
  );
}
