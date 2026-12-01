import { getTranslations } from 'next-intl/server';

import { BrandMark } from '@/components/brand-mark';
import { CityIllustration } from '@/components/illustrations';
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
      <div className="relative h-[38dvh] min-h-52 overflow-hidden">
        <CityIllustration className="absolute inset-0 size-full" />
        <div className="to-background absolute inset-x-0 bottom-0 h-10 bg-linear-to-b from-transparent" />
      </div>
      <div className="relative z-[1] -mt-8 flex flex-1 flex-col gap-4 px-6 pb-6">
        <BrandMark className="ring-background ring-4" />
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
        </div>
      </div>
    </main>
  );
}
