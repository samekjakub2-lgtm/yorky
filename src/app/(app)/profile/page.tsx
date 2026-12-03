import { AppVersion } from '@/components/app-version';
import { ProfileView } from '@/features/profile/profile-view';

export default function ProfilePage() {
  return (
    <>
      <ProfileView />
      <AppVersion />
    </>
  );
}
