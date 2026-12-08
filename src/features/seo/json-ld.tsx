import { SITE_URL } from '@/config/legal';
import type { Locale } from '@/i18n/config';

import { absoluteUrl, BRAND_LOGO, SITE_NAME } from './metadata';

type JsonLdData = Record<string, unknown>;

/**
 * Štruktúrované dáta. `<script type="application/ld+json">` je dátový blok – prehliadač ho
 * nespúšťa a CSP (`script-src`) ho neblokuje. `<` escapujeme, aby text nemohol ukončiť značku.
 */
export function JsonLd({ data }: { data: JsonLdData | JsonLdData[] }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }}
    />
  );
}

export function serializeJsonLd(data: JsonLdData | JsonLdData[]): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

const ORGANIZATION_ID = `${SITE_URL}/#organization`;

const ORGANIZATION = {
  '@type': 'Organization',
  '@id': ORGANIZATION_ID,
  name: SITE_NAME,
  url: SITE_URL,
  logo: {
    '@type': 'ImageObject',
    url: absoluteUrl(BRAND_LOGO.path),
    width: BRAND_LOGO.size,
    height: BRAND_LOGO.size,
  },
} as const;

/** Organizácia s logom na úvodke – Google z nej berie logo značky. */
export function organizationJsonLd(): JsonLdData {
  return { '@context': 'https://schema.org', ...ORGANIZATION };
}

export function webApplicationJsonLd(input: {
  locale: Locale;
  path: string;
  description: string;
}): JsonLdData {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: SITE_NAME,
    url: absoluteUrl(input.path),
    description: input.description,
    inLanguage: input.locale,
    applicationCategory: 'SocialNetworkingApplication',
    operatingSystem: 'Web, iOS, Android',
    browserRequirements: 'Requires JavaScript',
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' },
    publisher: ORGANIZATION,
  };
}

export function articleJsonLd(input: {
  locale: Locale;
  path: string;
  title: string;
  description: string;
  publishedAt: string;
  updatedAt: string;
  section: string;
}): JsonLdData {
  const url = absoluteUrl(input.path);
  return {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: input.title,
    description: input.description,
    inLanguage: input.locale,
    articleSection: input.section,
    datePublished: input.publishedAt,
    dateModified: input.updatedAt,
    mainEntityOfPage: { '@type': 'WebPage', '@id': url },
    url,
    image: absoluteUrl('/og/yorky.jpg'),
    author: ORGANIZATION,
    publisher: ORGANIZATION,
  };
}

export function faqPageJsonLd(input: {
  locale: Locale;
  path: string;
  faq: readonly { question: string; answer: string }[];
}): JsonLdData {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    url: absoluteUrl(input.path),
    inLanguage: input.locale,
    mainEntity: input.faq.map(({ question, answer }) => ({
      '@type': 'Question',
      name: question,
      acceptedAnswer: { '@type': 'Answer', text: answer },
    })),
  };
}

export function breadcrumbJsonLd(items: readonly { name: string; path: string }[]): JsonLdData {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: absoluteUrl(item.path),
    })),
  };
}
