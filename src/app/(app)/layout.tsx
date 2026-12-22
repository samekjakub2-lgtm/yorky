import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';

import { DiscoveryFiltersProvider } from '@/features/discovery/filters-context';
import { AppNav } from '@/features/navigation/app-nav';
import { UserIdProvider } from '@/features/auth/user-context';
import { hasMyCurrentConsents } from '@/features/legal/queries';
import { PremiumNotice } from '@/features/premium/premium-notice';
import { ActivityHeartbeat } from '@/features/presence/use-activity-heartbeat';
import { AttributeCatalogProvider } from '@/features/profile/attribute-catalog-context';
import { getAttributeCatalog, hasMyProfile } from '@/features/profile/queries';
import { readCanShowPushPrompt } from '@/features/push/push-hint-server';
import { PushPrompt } from '@/features/push/push-prompt';
import { PushSync } from '@/features/push/push-sync';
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
  // Voľby „O mne v skratke“ (spravuje admin) – klient ich potom obnovuje sám.
  const catalog = await getAttributeCatalog();
  const canShowPushPrompt = await readCanShowPushPrompt();

  return (
    <UserIdProvider userId={user.userId}>
      <AttributeCatalogProvider catalog={catalog}>
        <ActivityHeartbeat />
        <PushSync />
        <DiscoveryFiltersProvider>
          {/* Mobil: úzky stĺpec nad spodnou lištou. Od `md` bočná navigácia vľavo a širší obsah;
            obrazovky s formulármi si šírku zúžia samy (`max-w-2xl`). */}
          <div className="md:pl-20 lg:pl-64">
            <main className="mx-auto min-h-dvh max-w-md px-4 pt-[env(safe-area-inset-top)] pb-[calc(var(--bottom-nav)+env(safe-area-inset-bottom))] md:max-w-6xl md:px-8 md:pb-8">
              {children}
            </main>
          </div>
        </DiscoveryFiltersProvider>
        <AppNav />
        <PremiumNotice />
        <PushPrompt canShow={canShowPushPrompt} />
      </AttributeCatalogProvider>
    </UserIdProvider>
  );
}
