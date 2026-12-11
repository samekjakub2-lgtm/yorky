import { EyeOff, ImageOff, ShieldCheck, Smartphone } from 'lucide-react';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

import { buttonClassName } from '@/components/button';
import { SignedOutOnly } from '@/features/seo/app-return-nav';
import type { Locale } from '@/i18n/config';

export const SIGN_UP_PATH = '/sign-in?mode=register';

const POINTS = [
  { key: 'pointIcon', Icon: Smartphone },
  { key: 'pointExif', Icon: ImageOff },
  { key: 'pointAds', Icon: EyeOff },
] as const;

/** Nenápadná výzva na konci článku – registrácia a sľub súkromia. Žiadne vyskakovacie okná. */
export async function SignupCta({ locale }: { locale: Locale }) {
  const t = await getTranslations({ locale, namespace: 'guide.cta' });
  // Prihlásený účet už má – výzvu mu prehliadač skryje (server o session nevie).
  return (
    <SignedOutOnly>
      <aside className="bg-surface flex flex-col gap-4 rounded-3xl p-5">
        <div className="flex items-center gap-3">
          <span className="bg-brand text-on-brand flex size-10 shrink-0 items-center justify-center rounded-xl">
            <ShieldCheck aria-hidden className="size-5" />
          </span>
          <p className="text-lg leading-snug font-bold text-balance">{t('title')}</p>
        </div>
        <p className="text-muted text-sm">{t('text')}</p>
        <ul className="flex flex-col gap-2">
          {POINTS.map(({ key, Icon }) => (
            <li key={key} className="flex items-start gap-2 text-sm">
              <Icon aria-hidden className="text-accent mt-0.5 size-4 shrink-0" />
              <span>{t(key)}</span>
            </li>
          ))}
        </ul>
        <Link href={SIGN_UP_PATH} className={buttonClassName('primary')}>
          {t('button')}
        </Link>
      </aside>
    </SignedOutOnly>
  );
}
