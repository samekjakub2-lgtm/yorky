import { redirect } from 'next/navigation';

import { getStaffSession } from '@/features/admin/guard';
import { MfaView } from '@/features/admin/mfa-view';

export default async function AdminMfaPage() {
  const session = await getStaffSession();
  // Layout už vrátil 404 pre ne-adminov; overený admin ide rovno do panelu.
  if (session?.mfaVerified) redirect('/admin');
  return (
    <main className="px-4">
      <MfaView />
    </main>
  );
}
