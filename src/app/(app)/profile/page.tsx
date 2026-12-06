import { AppVersion } from '@/components/app-version';
import { ScreenBackdrop } from '@/components/screen-backdrop';
import { ProfileView } from '@/features/profile/profile-view';
import { NarrowColumn } from '@/components/narrow-column';

export default function ProfilePage() {
  return (
    <NarrowColumn>
      <ScreenBackdrop variant="profile" />
      <ProfileView />
      <AppVersion />
    </NarrowColumn>
  );
}
