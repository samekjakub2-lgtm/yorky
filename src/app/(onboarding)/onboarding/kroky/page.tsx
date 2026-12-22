import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

import { BrandMark } from '@/components/brand-mark';
import { ScreenBackdrop } from '@/components/screen-backdrop';
import { UserIdProvider } from '@/features/auth/user-context';
import { hasMyCurrentConsents } from '@/features/legal/queries';
import { getOnboardingState } from '@/features/onboarding/queries';
import { OnboardingStepsView } from '@/features/onboarding/steps-view';
import { AttributeCatalogProvider } from '@/features/profile/attribute-catalog-context';
import { getAttributeCatalog, hasMyProfile } from '@/features/profile/queries';
import { isMyAccountBanned } from '@/features/safety/queries';
import { SUSPENDED_PATH } from '@/lib/route-access';
import { getAuthUser } from '@/lib/supabase/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('onboarding.steps');
  return { title: t('metaTitle') };
}

/** Prvé kroky hneď po vytvorení profilu. Rovnaké podmienky vstupu ako aplikácia. */
export default async function OnboardingStepsPage() {
  const user = await getAuthUser();
  if (!user) redirect('/sign-in');
  if (await isMyAccountBanned()) redirect(SUSPENDED_PATH);
  if (!user.passwordSet) redirect('/set-password');
  if (!(await hasMyProfile())) redirect('/onboarding');
  if (!(await hasMyCurrentConsents())) redirect('/suhlas');
  const [{ step, role }, catalog] = await Promise.all([
    getOnboardingState(),
    getAttributeCatalog(),
  ]);
  if (!step) redirect('/discover');

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-5 px-6 pt-[calc(1.5rem+env(safe-area-inset-top))] pb-[calc(1rem+env(safe-area-inset-bottom))]">
      <ScreenBackdrop variant="welcome" inApp={false} />
      <BrandMark />
      <UserIdProvider userId={user.userId}>
        <AttributeCatalogProvider catalog={catalog}>
          <OnboardingStepsView initialStep={step} initialRole={role} />
        </AttributeCatalogProvider>
      </UserIdProvider>
    </main>
  );
}
