import type { MetadataRoute } from 'next';

import { LEGAL_PATHS, SITE_URL } from '@/config/legal';

/** Indexovať sa smú iba verejné právne stránky; zvyšok aplikácie je súkromný. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: Object.values(LEGAL_PATHS), disallow: '/' },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
