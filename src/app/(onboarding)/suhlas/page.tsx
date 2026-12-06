import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

import { ScreenBackdrop } from '@/components/screen-backdrop';
import { BrandMark } from '@/components/brand-mark';
import { ConsentForm } from '@/features/legal/consent-form';
import { LegalLinks } from '@/features/legal/legal-links';
import { hasMyCurrentConsents } from '@/features/legal/queries';
import { hasMyProfile } from '@/features/profile/queries';
import { getAuthUser } from '@/lib/supabase/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('legal.consentScreen');
  return { title: t('title') };
}

/**
 * Súhlas k aktuálnym verziám VOP a zásad – pre účty spred zavedenia súhlasov
 * a po každom zvýšení TERMS_VERSION / PRIVACY_VERSION.
 */
export default async function ConsentPage() {
  const user = await getAuthUser();
  if (!user) redirect('/sign-in');
  if (!user.passwordSet) redirect('/set-password');
  if (!(await hasMyProfile())) redirect('/onboarding');
  if (await hasMyCurrentConsents()) redirect('/discover');

  const t = await getTranslations('legal.consentScreen');
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-6 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      <ScreenBackdrop variant="welcome" inApp={false} />
      <BrandMark />
      <h1 className="text-3xl leading-tight font-extrabold tracking-tight">{t('title')}</h1>
      <p className="text-muted">{t('subtitle')}</p>
      <ConsentForm />
      <LegalLinks className="text-muted" />
    </main>
  );
}
