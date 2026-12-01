import { getTranslations } from 'next-intl/server';

import { CityIllustration } from '@/components/illustrations';
import { ArticleCard } from '@/features/guide/article-card';
import { articlesInCategory } from '@/features/guide/content';
import { SignupCta } from '@/features/guide/signup-cta';
import { GUIDE_CATEGORIES } from '@/features/guide/types';
import { breadcrumbJsonLd, JsonLd } from '@/features/seo/json-ld';
import { LanguageSwitch } from '@/features/seo/public-shell';
import { GUIDE_PATHS, HOME_PATHS } from '@/features/seo/paths';
import type { Locale } from '@/i18n/config';

/** Zoznam článkov Sprievodcu podľa kategórií. */
export async function GuideIndexView({ locale }: { locale: Locale }) {
  const t = await getTranslations({ locale, namespace: 'guide' });
  const tSeo = await getTranslations({ locale, namespace: 'seo' });
  const other: Locale = locale === 'sk' ? 'cs' : 'sk';
  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-4">
        <div className="bg-night relative h-32 overflow-hidden rounded-3xl">
          <CityIllustration className="absolute inset-0 size-full" />
        </div>
        <h1 className="text-[2.25rem] leading-[1.1] font-extrabold tracking-tight text-balance">
          {t('title')}
        </h1>
        <p className="text-muted text-[1.0625rem] leading-relaxed text-pretty">{t('intro')}</p>
        <LanguageSwitch href={GUIDE_PATHS[other]} locale={locale} />
      </header>

      {GUIDE_CATEGORIES.map((category) => {
        const articles = articlesInCategory(category);
        return (
          <section key={category} id={category} className="flex scroll-mt-6 flex-col gap-3">
            <h2 className="text-xl font-extrabold tracking-tight">
              {t(`categories.${category}.title`)}
            </h2>
            <p className="text-muted text-sm">{t(`categories.${category}.text`)}</p>
            {articles.length > 0 ? (
              <ul className="flex flex-col gap-3">
                {articles.map((article) => (
                  <li key={article.id}>
                    <ArticleCard article={article} locale={locale} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted text-sm italic">{t('comingSoon')}</p>
            )}
          </section>
        );
      })}

      <SignupCta locale={locale} />
      <JsonLd
        data={breadcrumbJsonLd([
          { name: tSeo('home'), path: HOME_PATHS[locale] },
          { name: t('title'), path: GUIDE_PATHS[locale] },
        ])}
      />
    </div>
  );
}
