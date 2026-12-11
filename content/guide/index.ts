import type { Article } from '@/features/guide/types';

import { alternativeCs } from './cs/alternativa-ke-grindru';
import { firstDateCs } from './cs/bezpecna-prvni-schuzka-checklist';
import { bisexualityCs } from './cs/bisexualita-a-diskretni-seznamovani';
import { photosLocationCs } from './cs/co-prozrazuji-fotky-a-poloha';
import { comingOutCs } from './cs/coming-out-vlastnim-tempem';
import { profileCs } from './cs/jak-nastavit-profil-na-seznamce';
import { newsCzechiaCs } from './cs/manzelstvi-pro-vsechny-cesko-prosinec-2026';
import { newsSlovakiaCs } from './cs/stejnopohlavni-pary-na-slovensku-podzim-2026';
import { newsWorldCs } from './cs/evropa-a-svet-novinky-prosinec-2026';
import { profileSk } from './sk/ako-nastavit-profil-na-zoznamke';
import { alternativeSk } from './sk/alternativa-ku-grindru';
import { firstDateSk } from './sk/bezpecne-prve-stretnutie-checklist';
import { bisexualitySk } from './sk/bisexualita-a-diskretne-zoznamovanie';
import { photosLocationSk } from './sk/co-prezradzaju-fotky-a-poloha';
import { comingOutSk } from './sk/coming-out-vlastnym-tempom';
import { newsWorldSk } from './sk/europa-a-svet-novinky-december-2026';
import { newsCzechiaSk } from './sk/manzelstvo-pre-vsetkych-cesko-december-2026';
import { newsSlovakiaSk } from './sk/pary-rovnakeho-pohlavia-slovensko-jesen-2026';

/**
 * Články Sprievodcu. Nový článok = súbor v `sk/` aj `cs/` + jeden záznam tu.
 * Novinky (`category: 'news'`) majú v názve aj texte dátum „Stav k …“ a zdroje na konci; zoraďujú sa od najnovšej.
 * Kontroly (párovanie jazykov, dĺžka, slugy, súvisiace články) sú v src/__tests__/guide-content.test.ts.
 */
export const ARTICLES: readonly Article[] = [
  {
    id: 'news-slovakia-2026-autumn',
    category: 'news',
    publishedAt: '2026-12-11',
    updatedAt: '2026-12-11',
    related: ['news-czechia-2026-12', 'news-world-2026-12'],
    texts: { sk: newsSlovakiaSk, cs: newsSlovakiaCs },
  },
  {
    id: 'news-czechia-2026-12',
    category: 'news',
    publishedAt: '2026-12-11',
    updatedAt: '2026-12-11',
    related: ['news-slovakia-2026-autumn', 'news-world-2026-12'],
    texts: { sk: newsCzechiaSk, cs: newsCzechiaCs },
  },
  {
    id: 'news-world-2026-12',
    category: 'news',
    publishedAt: '2026-12-11',
    updatedAt: '2026-12-11',
    related: ['news-slovakia-2026-autumn', 'news-czechia-2026-12'],
    texts: { sk: newsWorldSk, cs: newsWorldCs },
  },
  {
    id: 'coming-out',
    category: 'comingOut',
    publishedAt: '2026-12-01',
    updatedAt: '2026-12-01',
    related: ['bisexuality', 'photos-location'],
    texts: { sk: comingOutSk, cs: comingOutCs },
  },
  {
    id: 'bisexuality',
    category: 'comingOut',
    publishedAt: '2026-12-01',
    updatedAt: '2026-12-01',
    related: ['coming-out', 'profile'],
    texts: { sk: bisexualitySk, cs: bisexualityCs },
  },
  {
    id: 'first-date',
    category: 'safety',
    publishedAt: '2026-12-01',
    updatedAt: '2026-12-01',
    related: ['photos-location', 'profile'],
    texts: { sk: firstDateSk, cs: firstDateCs },
  },
  {
    id: 'photos-location',
    category: 'safety',
    publishedAt: '2026-12-01',
    updatedAt: '2026-12-01',
    related: ['first-date', 'alternative'],
    texts: { sk: photosLocationSk, cs: photosLocationCs },
  },
  {
    id: 'alternative',
    category: 'dating',
    publishedAt: '2026-12-01',
    updatedAt: '2026-12-01',
    related: ['photos-location', 'profile'],
    texts: { sk: alternativeSk, cs: alternativeCs },
  },
  {
    id: 'profile',
    category: 'dating',
    publishedAt: '2026-12-01',
    updatedAt: '2026-12-01',
    related: ['first-date', 'alternative'],
    texts: { sk: profileSk, cs: profileCs },
  },
];
