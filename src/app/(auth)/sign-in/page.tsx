import { getTranslations } from 'next-intl/server';

import { AppVersion } from '@/components/app-version';
import { BrandHero } from '@/components/brand-mark';
import { SignInForm } from '@/features/auth/sign-in-form';
import { LegalLinks } from '@/features/legal/legal-links';
import { LanguageSwitcher } from '@/features/locale/language-switcher';

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[]; mode?: string | string[] }>;
}) {
  const t = await getTranslations('auth');
  const { error, mode } = await searchParams;
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col pb-[env(safe-area-inset-bottom)]">
      <BrandHero fadeTo="to-background" />
      <div className="relative z-[1] -mt-4 flex flex-1 flex-col gap-4 px-6 pb-6">
        <h1 className="text-3xl leading-tight font-extrabold tracking-tight">{t('title')}</h1>
        <p className="text-muted -mt-2">{t('subtitle')}</p>
        {error === 'link' && (
          <p role="alert" className="text-sm text-red-600">
            {t('errors.invalidLink')}
          </p>
        )}
        <SignInForm startWithRegistration={mode === 'register'} />
        <div className="text-muted mt-auto flex flex-col gap-1">
          <p className="text-xs">{t('ageNotice')}</p>
          <LegalLinks />
          <LanguageSwitcher className="mt-1" />
          <AppVersion />
        </div>
      </div>
    </main>
  );
}
