'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { useState, useTransition } from 'react';

import { type Locale, locales } from '@/i18n/config';

import { setLanguage } from './actions';

/**
 * Prepínač „SK | CZ“. Uloží ručnú voľbu (cookie + účet) a obnoví stránku cez
 * router.refresh() – zmení sa texty, <html lang>, dátumy aj množné čísla bez reloadu.
 *
 * `paths`: na verejných stránkach s jazykom v URL (úvodka `/` ↔ `/cs`) zároveň prejde
 * na adresu v zvolenom jazyku, aby URL a hreflang sedeli.
 */
export function LanguageSwitcher({
  tone = 'light',
  paths,
  className = '',
}: {
  tone?: 'light' | 'dark';
  paths?: Record<Locale, string>;
  className?: string;
}) {
  const t = useTranslations('language');
  const current = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);

  const choose = (locale: Locale) => {
    if (locale === current || pending) return;
    startTransition(async () => {
      const result = await setLanguage(locale);
      setFailed(!result.ok);
      const target = paths?.[locale];
      if (target && target !== pathname) {
        // Jazyk je v URL (úvodka): zdieľaný root layout (<html lang>, preklady pre klienta)
        // sa pri bežnej navigácii neprekreslí – preto plná navigácia na adresu v novom jazyku.
        window.location.assign(target);
      } else {
        router.refresh();
      }
    });
  };

  const base =
    tone === 'dark'
      ? 'bg-black/30 text-white/80 backdrop-blur-sm'
      : 'bg-black/5 text-muted dark:bg-white/10';
  const active = tone === 'dark' ? 'bg-white text-night' : 'bg-accent text-on-accent';

  return (
    <div className={className}>
      <div
        role="radiogroup"
        aria-label={t('switcherLabel')}
        aria-busy={pending}
        className={`inline-flex rounded-full p-1 ${base}`}>
        {locales.map((locale) => {
          const selected = locale === current;
          return (
            <button
              key={locale}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={t(`${locale}Name`)}
              lang={locale}
              disabled={pending}
              onClick={() => choose(locale)}
              className={`min-h-11 min-w-11 rounded-full px-3 text-sm font-semibold transition-colors ${
                selected ? active : ''
              }`}>
              {t(locale)}
            </button>
          );
        })}
      </div>
      {failed ? (
        <p role="alert" className="mt-1 text-xs text-red-600">
          {t('error')}
        </p>
      ) : null}
    </div>
  );
}
