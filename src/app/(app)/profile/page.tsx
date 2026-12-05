import { AppVersion } from '@/components/app-version';
import { ProfileView } from '@/features/profile/profile-view';
import { NarrowColumn } from '@/components/narrow-column';

export default function ProfilePage() {
  return (
    <NarrowColumn>
      <ProfileView />
      <AppVersion />
    </NarrowColumn>
  );
}
