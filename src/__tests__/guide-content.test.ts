import { describe, expect, it } from 'vitest';

import { ARTICLES, findArticle, relatedArticles, wordCount } from '@/features/guide/content';
import { parseMarkdown } from '@/features/guide/markdown';
import { GUIDE_CATEGORIES } from '@/features/guide/types';
import { guidePath } from '@/features/seo/paths';
import type { Locale } from '@/i18n/config';

const LOCALES: Locale[] = ['sk', 'cs'];
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

describe('obsah Sprievodcu', () => {
  it('id a slugy sú unikátne a bez diakritiky', () => {
    const ids = ARTICLES.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const locale of LOCALES) {
      const slugs = ARTICLES.map((a) => a.texts[locale].slug);
      expect(new Set(slugs).size).toBe(slugs.length);
      for (const slug of slugs) expect(slug).toMatch(SLUG);
    }
  });

  it.each(ARTICLES.map((a) => [a.id, a] as const))('%s má platné metadáta', (_, article) => {
    expect(GUIDE_CATEGORIES).toContain(article.category);
    expect(article.publishedAt).toMatch(DATE);
    expect(article.updatedAt).toMatch(DATE);
    expect(article.updatedAt >= article.publishedAt).toBe(true);
    for (const id of article.related ?? []) {
      expect(
        ARTICLES.some((a) => a.id === id && a.id !== article.id),
        id,
      ).toBe(true);
    }
  });

  it.each(ARTICLES.flatMap((a) => LOCALES.map((l) => [a.id, l, a.texts[l]] as const)))(
    '%s (%s): titulok, popis a dĺžka textu',
    (_, locale, text) => {
      expect((text.seoTitle ?? text.title).length).toBeLessThanOrEqual(62);
      expect(text.title.length).toBeLessThanOrEqual(80);
      expect(text.description.length).toBeGreaterThanOrEqual(80);
      expect(text.description.length).toBeLessThanOrEqual(170);
      const words = wordCount(text.body);
      expect(words).toBeGreaterThanOrEqual(600);
      expect(words).toBeLessThanOrEqual(900);
      // Interné odkazy smerujú do Sprievodcu alebo na mesto v rovnakom jazyku.
      for (const [, href] of text.body.matchAll(/\]\((\/[^)\s]*)\)/g)) {
        const prefix = locale === 'cs' ? '/cs/' : '/';
        expect(href?.startsWith(prefix), href).toBe(true);
        if (locale === 'sk') expect(href?.startsWith('/cs/'), href).toBe(false);
      }
    },
  );

  it('interné odkazy na články v texte existujú', () => {
    for (const article of ARTICLES) {
      for (const locale of LOCALES) {
        for (const [, slug] of article.texts[locale].body.matchAll(
          /\]\((?:\/cs)?\/(?:sprievodca|pruvodce)\/([^)\s#]+)\)/g,
        )) {
          expect(findArticle(locale, slug ?? ''), slug).toBeDefined();
        }
      }
    }
  });

  it('telo sa dá rozparsovať a má aspoň tri sekcie', () => {
    for (const article of ARTICLES) {
      for (const locale of LOCALES) {
        const headings = parseMarkdown(article.texts[locale].body).filter(
          (b) => b.type === 'heading' && b.level === 2,
        );
        expect(headings.length).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it('súvisiace články nikdy neobsahujú samotný článok', () => {
    for (const article of ARTICLES) {
      const related = relatedArticles(article);
      expect(related).not.toContain(article);
      expect(related.length).toBeLessThanOrEqual(3);
    }
  });

  it('cesty článkov', () => {
    expect(guidePath('sk', 'x')).toBe('/sprievodca/x');
    expect(guidePath('cs', 'x')).toBe('/cs/pruvodce/x');
  });
});
