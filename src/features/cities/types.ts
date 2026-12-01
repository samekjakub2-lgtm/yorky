import type { Locale } from '@/i18n/config';

export type CityFaq = { question: string; answer: string };

/** Text stránky mesta v jednom jazyku – každé mesto má vlastný, nie šablónový text. */
export type CityText = {
  /** Názov mesta v danom jazyku (pätička, odkazy). */
  name: string;
  /** Nadpis H1 – unikátny pre každé mesto. */
  title: string;
  /** Základ `<title>` (do ~60 znakov). */
  metaTitle: string;
  /** `<meta name="description">` (do ~160 znakov). */
  description: string;
  /** Lokálny úvod – odseky. */
  intro: readonly string[];
  /** Príklad pásma vzdialenosti z tohto mesta (doplní spoločný text o mriežke). */
  gridExample: string;
  /** 3–4 lokálne otázky; rovnaké sa zobrazia na stránke aj v JSON-LD FAQPage. */
  faq: readonly CityFaq[];
};

export type City = {
  slug: string;
  country: 'sk' | 'cz';
  /** Blízke mestá (slugy) – odkazy na konci stránky. */
  nearby: readonly string[];
  /** Súvisiace články Sprievodcu (id). */
  guide: readonly string[];
  texts: Record<Locale, CityText>;
};
