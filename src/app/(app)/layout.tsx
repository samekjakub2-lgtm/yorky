import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';

import { AppVersion } from '@/components/app-version';
import { DiscoveryFiltersProvider } from '@/features/discovery/filters-context';
import { AppNav } from '@/features/navigation/app-nav';
import { UserIdProvider } from '@/features/auth/user-context';
import { hasMyCurrentConsents } from '@/features/legal/queries';
import { PremiumNotice } from '@/features/premium/premium-notice';
import { ActivityHeartbeat } from '@/features/presence/use-activity-heartbeat';
import { hasMyProfile } from '@/features/profile/queries';
import { isMyAccountBanned } from '@/features/safety/queries';
import { SUSPENDED_PATH } from '@/lib/route-access';
import { getAuthUser } from '@/lib/supabase/server';

/** Chránená časť aplikácie. Používateľa overuje server (getClaims), nie klient. */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const user = await getAuthUser();
  if (!user) redirect('/sign-in');
  // Zabanovaný účet: databáza mu už nič nedovolí, ukážeme mu prečo.
  if (await isMyAccountBanned()) redirect(SUSPENDED_PATH);
  // Po registrácii kódom si používateľ najprv nastaví heslo.
  if (!user.passwordSet) redirect('/set-password');
  // Bez profilu (prvé prihlásenie) najprv onboarding.
  if (!(await hasMyProfile())) redirect('/onboarding');
  // Bez súhlasu k aktuálnym verziám VOP a zásad (vrátane čl. 9 GDPR) ďalej nepustíme.
  if (!(await hasMyCurrentConsents())) redirect('/suhlas');

  return (
    <UserIdProvider userId={user.userId}>
      <ActivityHeartbeat />
      <DiscoveryFiltersProvider>
        <main
          data-app-shell
          className="mx-auto min-h-dvh max-w-md px-4 pt-[env(safe-area-inset-top)] pb-[calc(4.5rem+env(safe-area-inset-bottom))]">
          {children}
          <AppVersion />
        </main>
      </DiscoveryFiltersProvider>
      <AppNav />
      <PremiumNotice />
    </UserIdProvider>
  );
}
