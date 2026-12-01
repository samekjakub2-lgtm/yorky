import { cookies, headers } from 'next/headers';
import { getRequestConfig } from 'next-intl/server';

import { CONTENT_LOCALE_HEADER } from '@/features/seo/paths';
import { LOCALE_COOKIE, resolveLocale } from '@/i18n/config';

// Jazyk: verejný obsah podľa URL (hlavičku nastaví proxy) → ručná voľba (cookie) →
// Accept-Language → sk. Aplikácia nemá jazykový prefix v URL; výnimkou je verejný obsah pod /cs.
export default getRequestConfig(async () => {
  const headerList = await headers();
  const locale = resolveLocale({
    contentLocale: headerList.get(CONTENT_LOCALE_HEADER),
    cookie: (await cookies()).get(LOCALE_COOKIE)?.value,
    acceptLanguage: headerList.get('accept-language'),
  });

  return {
    locale,
    messages: (await import(`../../messages/${locale}.json`)).default,
  };
});
