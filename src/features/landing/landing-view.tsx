import { BellOff, MapPin, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { getLocale, getTranslations } from 'next-intl/server';

import { BrandMark } from '@/components/brand-mark';
import { buttonClassName } from '@/components/button';
import { CityIllustration } from '@/components/illustrations';
import { LegalLinks } from '@/features/legal/legal-links';
import { LanguageSwitcher } from '@/features/locale/language-switcher';
import { JsonLd, webApplicationJsonLd } from '@/features/seo/json-ld';
import { ContentLinks } from '@/features/seo/content-links';
import { HOME_PATHS } from '@/features/seo/paths';

const FEATURES = [
  { key: 'distance', Icon: MapPin },
  { key: 'notifications', Icon: BellOff },
  { key: 'delete', Icon: Trash2 },
] as const;

/** Úvodná stránka pre neprihlásených – slogan, výzva na registráciu a sľub súkromia. */
export async function LandingView() {
  const t = await getTranslations('landing');
  const locale = await getLocale();
  return (
    <main className="bg-night mx-auto flex min-h-dvh max-w-md flex-col text-white">
      <section className="flex flex-col">
        <div className="relative h-[34dvh] min-h-48 overflow-hidden">
          <CityIllustration className="absolute inset-0 size-full" />
          <div className="to-night absolute inset-x-0 bottom-0 h-16 bg-linear-to-b from-transparent" />
          <LanguageSwitcher
            tone="dark"
            paths={HOME_PATHS}
            className="absolute top-[max(0.75rem,env(safe-area-inset-top))] right-3"
          />
        </div>
        <div className="relative z-[1] -mt-10 flex flex-col gap-5 px-6 pb-8">
          <BrandMark className="ring-night size-12 ring-4" />
          <h1 className="text-[2.5rem] leading-[1.05] font-extrabold tracking-tight">
            {t('sloganLead')}{' '}
            <span className="from-accent to-accent-2 bg-linear-to-r bg-clip-text text-transparent">
              {t('sloganHighlight')}
            </span>
          </h1>
          <p className="text-base text-white/75">{t('subtitle')}</p>
          <div className="flex flex-col gap-3">
            <Link href="/sign-in?mode=register" className={buttonClassName('primary')}>
              {t('register')}
            </Link>
            <Link
              href="/sign-in"
              className={`${buttonClassName('secondary')} bg-white/10 text-white`}>
              {t('signIn')}
            </Link>
          </div>
        </div>
      </section>

      <section className="flex flex-col gap-4 px-6 pt-2 pb-[calc(2rem+env(safe-area-inset-bottom))]">
        <h2 className="text-lg font-bold">{t('privacyTitle')}</h2>
        <ul className="flex flex-col gap-3">
          {FEATURES.map(({ key, Icon }) => (
            <li key={key} className="flex items-start gap-3 rounded-2xl bg-white/5 p-4">
              <span className="bg-brand flex size-10 shrink-0 items-center justify-center rounded-xl">
                <Icon aria-hidden className="size-5" />
              </span>
              <div>
                <p className="font-semibold">{t(`features.${key}.title`)}</p>
                <p className="text-sm text-white/65">{t(`features.${key}.text`)}</p>
              </div>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-white/50">{t('ageNotice')}</p>
        <ContentLinks locale={locale} className="text-white/60" />
        <LegalLinks className="text-white/60" />
      </section>
      <JsonLd
        data={webApplicationJsonLd({
          locale,
          path: HOME_PATHS[locale],
          description: t('metaDescription'),
        })}
      />
    </main>
  );
}
