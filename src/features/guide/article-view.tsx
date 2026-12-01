import { getFormatter, getTranslations } from 'next-intl/server';

import { CityIllustration } from '@/components/illustrations';
import { ArticleCard } from '@/features/guide/article-card';
import { readingMinutes, relatedArticles } from '@/features/guide/content';
import { Markdown } from '@/features/guide/markdown';
import { SignupCta } from '@/features/guide/signup-cta';
import type { Article } from '@/features/guide/types';
import { articleJsonLd, breadcrumbJsonLd, JsonLd } from '@/features/seo/json-ld';
import { guidePath, HOME_PATHS } from '@/features/seo/paths';
import { Breadcrumbs, LanguageSwitch } from '@/features/seo/public-shell';
import type { Locale } from '@/i18n/config';

/** Článok Sprievodcu: text, nenápadné CTA a 2–3 súvisiace články. */
export async function ArticleView({ article, locale }: { article: Article; locale: Locale }) {
  const t = await getTranslations({ locale, namespace: 'guide' });
  const tSeo = await getTranslations({ locale, namespace: 'seo' });
  const format = await getFormatter({ locale });
  const text = article.texts[locale];
  const other: Locale = locale === 'sk' ? 'cs' : 'sk';
  const path = guidePath(locale, text.slug);
  const category = t(`categories.${article.category}.title`);
  const related = relatedArticles(article);

  return (
    <article lang={locale} className="flex flex-col gap-8">
      <header className="flex flex-col gap-4">
        <Breadcrumbs
          items={[
            { name: t('title'), href: guidePath(locale) },
            { name: category, href: `${guidePath(locale)}#${article.category}` },
          ]}
        />
        <div className="bg-night relative h-24 overflow-hidden rounded-3xl">
          <CityIllustration className="absolute inset-0 size-full" />
        </div>
        <h1 className="text-[2rem] leading-[1.12] font-extrabold tracking-tight text-balance">
          {text.title}
        </h1>
        <p className="text-muted text-[1.0625rem] leading-relaxed text-pretty">
          {text.description}
        </p>
        <p className="text-muted flex flex-wrap items-center gap-x-3 text-sm">
          <span>
            {t('updated', {
              date: format.dateTime(new Date(`${article.updatedAt}T00:00:00Z`), {
                dateStyle: 'long',
                timeZone: 'UTC',
              }),
            })}
          </span>
          <span aria-hidden>·</span>
          <span>{t('readingTime', { minutes: readingMinutes(text.body) })}</span>
        </p>
        <LanguageSwitch href={guidePath(other, article.texts[other].slug)} locale={locale} />
      </header>

      <Markdown source={text.body} />

      <SignupCta locale={locale} />

      {related.length > 0 ? (
        <section className="flex flex-col gap-3">
          <h2 className="text-xl font-extrabold tracking-tight">{t('related')}</h2>
          <ul className="flex flex-col gap-3">
            {related.map((item) => (
              <li key={item.id}>
                <ArticleCard article={item} locale={locale} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <JsonLd
        data={[
          articleJsonLd({
            locale,
            path,
            title: text.title,
            description: text.description,
            publishedAt: article.publishedAt,
            updatedAt: article.updatedAt,
            section: category,
          }),
          breadcrumbJsonLd([
            { name: tSeo('home'), path: HOME_PATHS[locale] },
            { name: t('title'), path: guidePath(locale) },
            { name: text.title, path },
          ]),
        ]}
      />
    </article>
  );
}
