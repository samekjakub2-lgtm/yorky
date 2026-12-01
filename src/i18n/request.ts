import { cookies, headers } from 'next/headers';
import { getRequestConfig } from 'next-intl/server';

import { CONTENT_LOCALE_HEADER } from '@/features/seo/paths';
import { defaultLocale, isLocale, LOCALE_COOKIE, localeFromAcceptLanguage } from '@/i18n/config';

// Jazyk: verejný obsah podľa URL (hlavičku nastaví proxy) → cookie → Accept-Language → sk.
// Aplikácia nemá jazykový prefix v URL; výnimkou je iba verejný obsah pod /cs.
export default getRequestConfig(async () => {
  const headerList = await headers();
  const contentLocale = headerList.get(CONTENT_LOCALE_HEADER);
  const cookieLocale = (await cookies()).get(LOCALE_COOKIE)?.value;
  const locale = isLocale(contentLocale)
    ? contentLocale
    : isLocale(cookieLocale)
      ? cookieLocale
      : (localeFromAcceptLanguage(headerList.get('accept-language')) ?? defaultLocale);

  return {
    locale,
    messages: (await import(`../../messages/${locale}.json`)).default,
  };
});
