import { AppVersion } from '@/components/app-version';
import { NarrowColumn } from '@/components/narrow-column';
import { ScreenBackdrop } from '@/components/screen-backdrop';
import { ProfileView } from '@/features/profile/profile-view';
import { parseProfileTab } from '@/features/profile/tabs';

export default async function ProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string | string[] }>;
}) {
  const { tab } = await searchParams;
  return (
    <NarrowColumn>
      <ScreenBackdrop variant="profile" />
      <ProfileView initialTab={parseProfileTab(tab)} />
      <AppVersion />
    </NarrowColumn>
  );
}
