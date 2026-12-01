import { ChevronDown, MapPin } from 'lucide-react';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

import { buttonClassName } from '@/components/button';
import { CityIllustration, PrivacyMapIllustration } from '@/components/illustrations';
import { findCity } from '@/features/cities/content';
import type { City } from '@/features/cities/types';
import { ArticleCard } from '@/features/guide/article-card';
import { articleById } from '@/features/guide/content';
import { SIGN_UP_PATH } from '@/features/guide/signup-cta';
import type { Article } from '@/features/guide/types';
import { breadcrumbJsonLd, faqPageJsonLd, JsonLd } from '@/features/seo/json-ld';
import { cityPath, HOME_PATHS } from '@/features/seo/paths';
import { Breadcrumbs, LanguageSwitch } from '@/features/seo/public-shell';
import type { Locale } from '@/i18n/config';

/** Ukážka pásiem vzdialenosti – rovnaké pravidlá ako server (< 1 km, po 1 km, nad 10 km po 5 km). */
const SAMPLE_BANDS = [null, 3, 15] as const;

/** Lokálna stránka mesta: úvod, mriežka okolia s ochranou polohy, FAQ a výzva. */
export async function CityView({ city, locale }: { city: City; locale: Locale }) {
  const t = await getTranslations({ locale, namespace: 'cities' });
  const tSeo = await getTranslations({ locale, namespace: 'seo' });
  const text = city.texts[locale];
  const other: Locale = locale === 'sk' ? 'cs' : 'sk';
  const path = cityPath(locale, city.slug);
  const nearby = city.nearby.map(findCity).filter((c): c is City => !!c);
  const articles = city.guide.map(articleById).filter((a): a is Article => !!a);

  return (
    <article lang={locale} className="flex flex-col gap-8">
      <header className="flex flex-col gap-4">
        <Breadcrumbs items={[{ name: t('breadcrumb') }, { name: text.name }]} />
        <div className="bg-night relative h-36 overflow-hidden rounded-3xl">
          <CityIllustration className="absolute inset-0 size-full" />
          <span className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-black/40 px-3 py-1 text-sm font-semibold text-white backdrop-blur">
            <MapPin aria-hidden className="size-4" />
            {text.name}
          </span>
        </div>
        <h1 className="text-[2rem] leading-[1.12] font-extrabold tracking-tight text-balance">
          {text.title}
        </h1>
        <LanguageSwitch href={cityPath(other, city.slug)} locale={locale} />
      </header>

      <div className="flex max-w-[65ch] flex-col gap-5 text-[1.0625rem] leading-[1.7] text-pretty hyphens-auto">
        {text.intro.map((paragraph) => (
          <p key={paragraph.slice(0, 32)}>{paragraph}</p>
        ))}
      </div>

      <Link href={SIGN_UP_PATH} className={buttonClassName('primary')}>
        {t('cta')}
      </Link>

      <section className="bg-surface flex flex-col gap-4 rounded-3xl p-5">
        <h2 className="text-xl font-extrabold tracking-tight">{t('gridTitle')}</h2>
        <PrivacyMapIllustration className="mx-auto w-full max-w-64" />
        <p className="leading-relaxed text-pretty">{t('gridText')}</p>
        <p className="leading-relaxed text-pretty">{text.gridExample}</p>
        <div className="flex flex-col gap-2">
          <p className="text-muted text-sm font-semibold">{t('bandsLabel')}</p>
          <ul className="flex flex-wrap gap-2">
            {SAMPLE_BANDS.map((km) => (
              <li
                key={km ?? 0}
                className="bg-background rounded-full px-3 py-1.5 text-sm font-semibold tabular-nums">
                {km === null ? t('bandNear') : t('band', { km })}
              </li>
            ))}
          </ul>
        </div>
        <p className="text-muted text-sm">{t('hideDistance')}</p>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-extrabold tracking-tight">{t('faqTitle')}</h2>
        <div className="flex flex-col gap-2">
          {text.faq.map((item) => (
            <details key={item.question} className="bg-surface group rounded-2xl">
              <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 font-semibold [&::-webkit-details-marker]:hidden">
                {item.question}
                <ChevronDown
                  aria-hidden
                  className="text-muted size-5 shrink-0 transition-transform group-open:rotate-180"
                />
              </summary>
              <p className="px-4 pb-4 leading-relaxed text-pretty">{item.answer}</p>
            </details>
          ))}
        </div>
      </section>

      <div className="flex flex-col gap-2">
        <Link href={SIGN_UP_PATH} className={buttonClassName('primary')}>
          {t('cta')}
        </Link>
        <p className="text-muted text-center text-xs">{t('ctaNote')}</p>
      </div>

      {articles.length > 0 ? (
        <section className="flex flex-col gap-3">
          <h2 className="text-xl font-extrabold tracking-tight">{t('readAlso')}</h2>
          <ul className="flex flex-col gap-3">
            {articles.map((article) => (
              <li key={article.id}>
                <ArticleCard article={article} locale={locale} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {nearby.length > 0 ? (
        <section className="flex flex-col gap-2">
          <h2 className="text-xl font-extrabold tracking-tight">{t('nearby')}</h2>
          <ul className="flex flex-wrap gap-2">
            {nearby.map((item) => (
              <li key={item.slug}>
                <Link
                  href={cityPath(locale, item.slug)}
                  className="bg-surface inline-flex min-h-11 items-center rounded-full px-4 text-sm font-semibold">
                  {item.texts[locale].name}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <JsonLd
        data={[
          faqPageJsonLd({ locale, path, faq: text.faq }),
          breadcrumbJsonLd([
            { name: tSeo('home'), path: HOME_PATHS[locale] },
            { name: text.name, path },
          ]),
        ]}
      />
    </article>
  );
}
