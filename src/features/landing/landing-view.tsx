import { BellOff, MapPin, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { getLocale, getTranslations } from 'next-intl/server';

import { BrandHero } from '@/components/brand-mark';
import { buttonClassName } from '@/components/button';
import { LegalLinks } from '@/features/legal/legal-links';
import { LanguageSwitcher } from '@/features/locale/language-switcher';
import { JsonLd, organizationJsonLd, webApplicationJsonLd } from '@/features/seo/json-ld';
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
    // Desktop: dva stĺpce – slogan a tlačidlá vľavo, sľub súkromia vpravo; mobil bez zmeny.
    <div className="bg-night min-h-dvh">
      <main className="bg-night mx-auto flex min-h-dvh max-w-md flex-col text-[#fdeee2] md:grid md:max-w-6xl md:grid-cols-2 md:content-center md:items-center md:gap-x-12 md:px-8 md:py-12">
        <section className="flex flex-col md:overflow-hidden md:rounded-3xl">
          <BrandHero>
            <LanguageSwitcher
              tone="dark"
              paths={HOME_PATHS}
              className="absolute top-[max(0.75rem,env(safe-area-inset-top))] right-3"
            />
          </BrandHero>
          <div className="relative z-[1] -mt-6 flex flex-col gap-5 px-6 pb-8">
            <h1 className="text-[2.5rem] leading-[1.05] font-extrabold tracking-tight">
              {t('sloganLead')}{' '}
              <span className="bg-linear-to-r from-[#ef5f63] to-[#ffc29a] bg-clip-text text-transparent">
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

        <section className="flex flex-col gap-4 px-6 pt-2 pb-[calc(2rem+env(safe-area-inset-bottom))] md:pt-0">
          <h2 className="text-lg font-bold">{t('privacyTitle')}</h2>
          <ul className="flex flex-col gap-3">
            {FEATURES.map(({ key, Icon }) => (
              <li key={key} className="flex items-start gap-3 rounded-2xl bg-white/5 p-4">
                <span className="bg-brand text-on-brand flex size-10 shrink-0 items-center justify-center rounded-xl">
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
          data={[
            organizationJsonLd(),
            webApplicationJsonLd({
              locale,
              path: HOME_PATHS[locale],
              description: t('metaDescription'),
            }),
          ]}
        />
      </main>
    </div>
  );
}
