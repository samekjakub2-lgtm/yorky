import type { MetadataRoute } from 'next';

import { LEGAL_PATHS, SITE_URL } from '@/config/legal';
import { OG_IMAGE } from '@/features/seo/metadata';
import { PUBLIC_CONTENT_PREFIXES } from '@/features/seo/paths';

/**
 * Allowlist: indexuje sa úvodka, verejný obsah a právne stránky; všetko ostatné je zakázané
 * cez `Disallow: /`. Admin panel tu zámerne nemenujeme – riadok `Disallow: /admin` by
 * prezradil jeho existenciu (inak je nerozlíšiteľný od neexistujúcej adresy).
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: [
        '/$',
        ...PUBLIC_CONTENT_PREFIXES,
        ...Object.values(LEGAL_PATHS),
        '/_next/static/',
        OG_IMAGE.path,
        // Favicon a logo pre výsledky vyhľadávania (Google ich musí vedieť stiahnuť).
        '/brand/',
        '/favicon.ico',
      ],
      disallow: '/',
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
