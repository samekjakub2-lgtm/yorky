import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

import { CITIES, footerCities } from '@/features/cities/content';
import { cityPath, guidePath } from '@/features/seo/paths';
import type { Locale } from '@/i18n/config';

/**
 * Diskrétne odkazy na Sprievodcu a stránky miest (pätička úvodky a verejných stránok).
 * `all` = všetky mestá (pätička obsahu), inak iba hlavné mestá podľa jazyka (úvodka).
 */
export async function ContentLinks({
  locale,
  all = false,
  className = '',
}: {
  locale: Locale;
  all?: boolean;
  className?: string;
}) {
  const t = await getTranslations({ locale, namespace: 'seo' });
  const cities = all ? CITIES : footerCities(locale);
  return (
    <nav aria-label={t('contentNav')} className={className}>
      <ul className="flex flex-wrap gap-x-4">
        <li>
          <Link
            href={guidePath(locale)}
            className="inline-flex min-h-11 items-center text-xs font-semibold underline underline-offset-4">
            {t('guide')}
          </Link>
        </li>
        {cities.map((city) => (
          <li key={city.slug}>
            <Link
              href={cityPath(locale, city.slug)}
              className="inline-flex min-h-11 items-center text-xs underline underline-offset-4">
              {city.texts[locale].name}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
