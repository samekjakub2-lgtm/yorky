import type { MetadataRoute } from 'next';

import { LEGAL_PATHS, SITE_URL } from '@/config/legal';

export default function sitemap(): MetadataRoute.Sitemap {
  return Object.values(LEGAL_PATHS).map((path) => ({ url: `${SITE_URL}${path}` }));
}
