import { requireStaffPage } from '@/features/admin/guard';
import { ProfileOptionsView } from '@/features/admin/profile-options-view';

/** Voľby „O mne v skratke“ – iba admin (moderátor dostane 404). */
export default async function AdminProfileOptionsPage() {
  await requireStaffPage('admin');
  return <ProfileOptionsView />;
}
