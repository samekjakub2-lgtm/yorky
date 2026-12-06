import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

import { ScreenBackdrop } from '@/components/screen-backdrop';
import { BrandMark } from '@/components/brand-mark';
import { Button } from '@/components/button';
import { signOut } from '@/features/auth/actions';
import { LegalLinks } from '@/features/legal/legal-links';
import { OnboardingView } from '@/features/profile/onboarding-view';
import { hasMyProfile } from '@/features/profile/queries';
import { getAuthUser } from '@/lib/supabase/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('onboarding');
  return { title: t('title') };
}

/** Prvé prihlásenie: vytvorenie profilu. Kto už profil má, ide rovno do aplikácie. */
export default async function OnboardingPage() {
  const user = await getAuthUser();
  if (!user) redirect('/sign-in');
  if (!user.passwordSet) redirect('/set-password');
  if (await hasMyProfile()) redirect('/discover');

  const t = await getTranslations('onboarding');
  const tProfile = await getTranslations('profile');
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-6 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      <ScreenBackdrop variant="welcome" inApp={false} />
      <BrandMark />
      <h1 className="text-3xl leading-tight font-extrabold tracking-tight">{t('title')}</h1>
      <p className="text-muted">{t('subtitle')}</p>
      <OnboardingView />
      <LegalLinks className="text-muted" />
      <form action={signOut}>
        <Button type="submit" variant="secondary">
          {tProfile('signOut')}
        </Button>
      </form>
    </main>
  );
}
