import { describe, expect, it } from 'vitest';

import robots from '@/app/robots';
import sitemap from '@/app/sitemap';
import { CITIES } from '@/features/cities/content';
import { ARTICLES } from '@/features/guide/content';
import { headingId, parseMarkdown } from '@/features/guide/markdown';
import { faqPageJsonLd, organizationJsonLd, serializeJsonLd } from '@/features/seo/json-ld';
import {
  BRAND_ICON_SIZES,
  BRAND_ICONS,
  BRAND_LOGO,
  languageAlternates,
  seoMetadata,
} from '@/features/seo/metadata';
import { contentLocaleForPath, isPublicContentPath } from '@/features/seo/paths';

describe('jazyk verejného obsahu podľa URL', () => {
  it.each([
    ['/sprievodca', 'sk'],
    ['/sprievodca/clanok', 'sk'],
    ['/mesta/brno', 'sk'],
    ['/cs', 'cs'],
    ['/cs/pruvodce/clanek', 'cs'],
    ['/cs/mesta/brno', 'cs'],
  ])('%s → %s', (path, locale) => expect(contentLocaleForPath(path)).toBe(locale));

  it.each(['/', '/discover', '/podmienky', '/csx', '/sprievodcax', '/admin'])(
    '%s ostáva podľa cookie',
    (path) => {
      expect(contentLocaleForPath(path)).toBeNull();
      expect(isPublicContentPath(path)).toBe(false);
    },
  );
});

describe('robots.txt', () => {
  const rules = robots().rules;
  const rule = Array.isArray(rules) ? rules[0] : rules;

  it('povoľuje verejné stránky a zvyšok zakazuje', () => {
    expect(rule?.allow).toEqual(
      expect.arrayContaining([
        '/$',
        '/sprievodca',
        '/mesta',
        '/cs',
        '/podmienky',
        '/_next/static/',
      ]),
    );
    expect(rule?.disallow).toBe('/');
  });

  it('povoľuje favicon a logo, aby ich Google ukázal vo výsledkoch', () => {
    const allow = (Array.isArray(rule?.allow) ? rule.allow : [rule?.allow]) as string[];
    const allowed = (path: string) => allow.some((prefix) => path.startsWith(prefix));
    for (const { url } of BRAND_ICONS.icon) expect(allowed(url)).toBe(true);
    expect(allowed(BRAND_LOGO.path)).toBe(true);
    expect(allowed('/favicon.ico')).toBe(true);
  });

  it('nemenuje admin panel ani interné cesty', () => {
    expect(JSON.stringify(robots())).not.toMatch(/admin/);
  });
});

describe('sitemap.xml', () => {
  const urls = sitemap().map((entry) => entry.url);

  it('obsahuje úvod, Sprievodcu, všetky články, mestá a právne stránky', () => {
    expect(urls).toContain('https://www.yorky.sk');
    expect(urls).toContain('https://www.yorky.sk/cs');
    expect(urls).toContain('https://www.yorky.sk/sprievodca');
    expect(urls).toContain('https://www.yorky.sk/cs/pruvodce');
    for (const path of ['/podmienky', '/sukromie', '/kontakt']) {
      expect(urls).toContain(`https://www.yorky.sk${path}`);
    }
    for (const article of ARTICLES) {
      expect(urls).toContain(`https://www.yorky.sk/sprievodca/${article.texts.sk.slug}`);
      expect(urls).toContain(`https://www.yorky.sk/cs/pruvodce/${article.texts.cs.slug}`);
    }
    for (const city of CITIES) {
      expect(urls).toContain(`https://www.yorky.sk/mesta/${city.slug}`);
      expect(urls).toContain(`https://www.yorky.sk/cs/mesta/${city.slug}`);
    }
    expect(new Set(urls).size).toBe(urls.length);
  });

  it('jazykové verzie majú hreflang', () => {
    const entry = sitemap().find((e) => e.url === 'https://www.yorky.sk/mesta/brno');
    expect(entry?.alternates?.languages).toEqual({
      'sk-SK': 'https://www.yorky.sk/mesta/brno',
      'cs-CZ': 'https://www.yorky.sk/cs/mesta/brno',
      'x-default': 'https://www.yorky.sk/mesta/brno',
    });
  });
});

describe('metadata', () => {
  it('canonical, hreflang, OpenGraph a index', () => {
    const meta = seoMetadata({
      locale: 'cs',
      paths: { sk: '/mesta/brno', cs: '/cs/mesta/brno' },
      title: 'Brno',
      description: 'Popis',
      imageAlt: 'Yorky',
    });
    expect(meta.alternates?.canonical).toBe('https://www.yorky.sk/cs/mesta/brno');
    expect(meta.alternates?.languages).toEqual(
      languageAlternates({ sk: '/mesta/brno', cs: '/cs/mesta/brno' }),
    );
    expect(meta.title).toEqual({ absolute: 'Brno · Yorky' });
    expect(meta.robots).toEqual({ index: true, follow: true });
    expect(meta.openGraph).toMatchObject({ locale: 'cs_CZ', alternateLocale: ['sk_SK'] });
    expect(meta.icons).toEqual(BRAND_ICONS);
  });

  it('favicon pre Google je štvorcový a má rozmer násobku 48 px', () => {
    for (const size of BRAND_ICON_SIZES) expect(size % 48).toBe(0);
    for (const { sizes } of BRAND_ICONS.icon) expect(sizes).toMatch(/^(\d+)x\1$/);
  });
});

describe('JSON-LD', () => {
  it('escapuje < aby text nemohol ukončiť <script>', () => {
    const out = serializeJsonLd(
      faqPageJsonLd({
        locale: 'sk',
        path: '/mesta/x',
        faq: [{ question: '</script><b>', answer: 'a' }],
      }),
    );
    expect(out).not.toContain('<');
    expect(JSON.parse(out)).toMatchObject({ '@type': 'FAQPage' });
  });

  it('Organization má logo na vlastnej doméne', () => {
    expect(organizationJsonLd()).toMatchObject({
      '@type': 'Organization',
      url: 'https://www.yorky.sk',
      logo: { url: `https://www.yorky.sk${BRAND_LOGO.path}` },
    });
  });
});

describe('Markdown', () => {
  it('rozpozná nadpisy, zoznamy, checklist a tip', () => {
    const blocks = parseMarkdown(
      '## Nadpis\n\nOdsek\nna dva riadky.\n\n- a\n- b\n\n1. prvý\n2. druhý\n\n- [ ] úloha\n\n> tip\n> pokračuje',
    );
    expect(blocks).toEqual([
      { type: 'heading', level: 2, text: 'Nadpis' },
      { type: 'paragraph', text: 'Odsek na dva riadky.' },
      { type: 'list', ordered: false, items: ['a', 'b'] },
      { type: 'list', ordered: true, items: ['prvý', 'druhý'] },
      { type: 'checklist', items: ['úloha'] },
      { type: 'tip', text: 'tip pokračuje' },
    ]);
  });

  it('kotvy nadpisov sú bez diakritiky', () => {
    expect(headingId('Pred stretnutím: čo si overiť?')).toBe('pred-stretnutim-co-si-overit');
  });
});
