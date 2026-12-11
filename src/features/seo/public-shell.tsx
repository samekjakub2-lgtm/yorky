import Link from 'next/link';
import { getLocale, getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { BrandMark } from '@/components/brand-mark';
import { LegalLinks } from '@/features/legal/legal-links';
import { AppReturnLink, AppReturnNav } from '@/features/seo/app-return-nav';
import { ContentLinks } from '@/features/seo/content-links';
import { guidePath, HOME_PATHS } from '@/features/seo/paths';

/**
 * Kostra verejného obsahu (Sprievodca, mestá): bez prihlásenia, bez spodnej navigácie,
 * bez dát používateľov. Jazyk je daný URL (proxy nastaví hlavičku pre next-intl).
 */
export async function PublicShell({ children }: { children: ReactNode }) {
  const locale = await getLocale();
  const t = await getTranslations('seo');
  return (
    <div className="mx-auto flex min-h-dvh max-w-2xl flex-col px-5 pt-[calc(1rem+env(safe-area-inset-top))] pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
      <div aria-hidden className="bg-pride fixed inset-x-0 top-0 z-20 h-1" />
      <header className="mb-6 flex items-center justify-between gap-4">
        <Link
          href={HOME_PATHS[locale]}
          aria-label={t('home')}
          className="inline-flex min-h-11 items-center">
          <BrandMark className="size-10" />
        </Link>
        <div className="flex items-center gap-4">
          <Link
            href={guidePath(locale)}
            className="inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4">
            {t('guide')}
          </Link>
          <AppReturnLink />
        </div>
      </header>
      <main className="flex-1">{children}</main>
      <footer className="border-foreground/10 text-muted mt-12 flex flex-col gap-2 border-t pt-4">
        <ContentLinks locale={locale} all />
        <LegalLinks />
      </footer>
      <AppReturnNav />
    </div>
  );
}

/** Odkaz na druhú jazykovú verziu – úplné načítanie, aby sa zmenil aj `<html lang>`. */
export async function LanguageSwitch({ href, locale }: { href: string; locale: 'sk' | 'cs' }) {
  const t = await getTranslations({ locale, namespace: 'seo' });
  const other = locale === 'sk' ? 'cs' : 'sk';
  return (
    <a
      href={href}
      hrefLang={other}
      lang={other}
      className="text-muted inline-flex min-h-11 items-center text-sm underline underline-offset-4">
      {t('otherLanguage')}
    </a>
  );
}

/** Drobčeková navigácia (zhodná s JSON-LD BreadcrumbList). */
export async function Breadcrumbs({
  items,
}: {
  items: readonly { name: string; href?: string }[];
}) {
  const t = await getTranslations('seo');
  return (
    <nav aria-label={t('breadcrumb')} className="text-muted text-sm">
      <ol className="flex flex-wrap items-center gap-x-2">
        {items.map((item, index) => (
          <li key={item.name} className="flex items-center gap-x-2">
            {index > 0 ? <span aria-hidden>/</span> : null}
            {item.href ? (
              <Link
                href={item.href}
                className="inline-flex min-h-11 items-center underline-offset-4 hover:underline">
                {item.name}
              </Link>
            ) : (
              <span aria-current="page" className="line-clamp-1">
                {item.name}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
