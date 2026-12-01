import { describe, expect, it } from 'vitest';

import { CITIES, FOOTER_CITIES, findCity } from '@/features/cities/content';
import { ARTICLES } from '@/features/guide/content';
import type { Locale } from '@/i18n/config';

const LOCALES: Locale[] = ['sk', 'cs'];

const EXPECTED = [
  'bratislava',
  'kosice',
  'zilina',
  'banska-bystrica',
  'nitra',
  'trnava',
  'presov',
  'trencin',
  'praha',
  'brno',
  'ostrava',
  'plzen',
  'olomouc',
];

/** Vety textu bez názvu mesta – na odhalenie šablónového „doorway“ obsahu. */
function sentences(text: string, cityNames: string[]): string[] {
  let normalized = text.toLowerCase();
  for (const name of cityNames) normalized = normalized.replaceAll(name.toLowerCase(), '{mesto}');
  return normalized
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.split(/\s+/).length >= 5);
}

describe('stránky miest', () => {
  it('obsahujú všetkých 13 miest', () => {
    expect(CITIES.map((c) => c.slug).sort()).toEqual([...EXPECTED].sort());
  });

  it.each(CITIES.map((c) => [c.slug, c] as const))('%s má úplný text v SK aj CZ', (_, city) => {
    for (const id of city.guide)
      expect(
        ARTICLES.some((a) => a.id === id),
        id,
      ).toBe(true);
    for (const slug of city.nearby) {
      expect(findCity(slug), slug).toBeDefined();
      expect(slug).not.toBe(city.slug);
    }
    for (const locale of LOCALES) {
      const text = city.texts[locale];
      expect(text.metaTitle.length).toBeLessThanOrEqual(52);
      expect(text.description.length).toBeLessThanOrEqual(165);
      expect(text.intro.length).toBeGreaterThanOrEqual(2);
      expect(text.intro.join(' ').split(/\s+/).length).toBeGreaterThanOrEqual(90);
      expect(text.faq.length).toBeGreaterThanOrEqual(3);
      expect(text.faq.length).toBeLessThanOrEqual(4);
      expect(text.gridExample.length).toBeGreaterThan(40);
    }
  });

  it('nadpisy a titulky sú unikátne', () => {
    for (const locale of LOCALES) {
      const titles = CITIES.map((c) => c.texts[locale].title);
      const metaTitles = CITIES.map((c) => c.texts[locale].metaTitle);
      const descriptions = CITIES.map((c) => c.texts[locale].description);
      expect(new Set(titles).size).toBe(titles.length);
      expect(new Set(metaTitles).size).toBe(metaTitles.length);
      expect(new Set(descriptions).size).toBe(descriptions.length);
    }
  });

  it('úvody a FAQ nie sú copy-paste s vymeneným názvom mesta', () => {
    for (const locale of LOCALES) {
      const names = CITIES.map((c) => c.texts[locale].name);
      const seen = new Map<string, string>();
      for (const city of CITIES) {
        const text = city.texts[locale];
        const all = [
          ...text.intro,
          text.gridExample,
          ...text.faq.flatMap((f) => [f.question, f.answer]),
        ].join(' ');
        for (const sentence of new Set(sentences(all, names))) {
          const other = seen.get(sentence);
          expect(other, `${locale}: „${sentence}“ (${city.slug} aj ${other})`).toBeUndefined();
          seen.set(sentence, city.slug);
        }
      }
    }
  });

  it('pätička úvodky odkazuje iba na existujúce mestá', () => {
    for (const locale of LOCALES) {
      for (const slug of FOOTER_CITIES[locale]) expect(findCity(slug), slug).toBeDefined();
    }
  });
});
