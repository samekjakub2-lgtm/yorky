import './globals.css';

import type { Metadata, Viewport } from 'next';
import { Plus_Jakarta_Sans } from 'next/font/google';
import { NextIntlClientProvider } from 'next-intl';
import { getLocale, getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { Providers } from '@/app/providers';
import { SITE_URL } from '@/config/legal';
import { NEUTRAL_APPLE_ICON } from '@/features/seo/metadata';
import { readTheme } from '@/features/theme/server';
import { THEME_COLOR } from '@/features/theme/theme';

// Písmo sa pri builde stiahne a servuje z vlastnej domény – prehliadač nevolá Google.
const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin', 'latin-ext'],
  variable: '--font-jakarta',
  display: 'swap',
});

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('meta');
  return {
    metadataBase: new URL(SITE_URL),
    title: t('title'),
    description: t('description'),
    applicationName: t('title'),
    appleWebApp: { capable: true, title: t('title'), statusBarStyle: 'black-translucent' },
    formatDetection: { telephone: false },
    // Neutrálna ikona vnútri aplikácie; verejné stránky majú symbol loga (features/seo/metadata.ts).
    icons: {
      icon: [{ url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
      apple: NEUTRAL_APPLE_ICON,
    },
    // Predvolene sa neindexuje nič; verejné stránky to prepíšu (features/seo/metadata.ts).
    robots: { index: false, follow: false },
  };
}

export async function generateViewport(): Promise<Viewport> {
  const theme = await readTheme();
  return {
    width: 'device-width',
    initialScale: 1,
    viewportFit: 'cover',
    // Android: klávesnica zmenší rozloženie (aj `dvh`), takže hlavička chatu ostane hore a pole na
    // písanie tesne nad klávesnicou. Pri predvolenom `resizes-visual` Chrome odsunul celú stránku
    // nahor a hlavička s menom bola mimo obrazovky (iOS hodnotu ignoruje).
    interactiveWidget: 'resizes-content',
    // Farba lišty podľa zvolenej témy (predvolene tmavá), nie podľa systému.
    themeColor: THEME_COLOR[theme],
  };
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const [locale, theme] = await Promise.all([getLocale(), readTheme()]);
  return (
    <html lang={locale} className={`${jakarta.variable} ${theme}`}>
      <body className="min-h-dvh antialiased">
        <NextIntlClientProvider>
          <Providers>{children}</Providers>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
