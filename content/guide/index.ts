import type { Article } from '@/features/guide/types';

import { alternativeCs } from './cs/alternativa-ke-grindru';
import { firstDateCs } from './cs/bezpecna-prvni-schuzka-checklist';
import { bisexualityCs } from './cs/bisexualita-a-diskretni-seznamovani';
import { photosLocationCs } from './cs/co-prozrazuji-fotky-a-poloha';
import { comingOutCs } from './cs/coming-out-vlastnim-tempem';
import { profileCs } from './cs/jak-nastavit-profil-na-seznamce';
import { profileSk } from './sk/ako-nastavit-profil-na-zoznamke';
import { alternativeSk } from './sk/alternativa-ku-grindru';
import { firstDateSk } from './sk/bezpecne-prve-stretnutie-checklist';
import { bisexualitySk } from './sk/bisexualita-a-diskretne-zoznamovanie';
import { photosLocationSk } from './sk/co-prezradzaju-fotky-a-poloha';
import { comingOutSk } from './sk/coming-out-vlastnym-tempom';

/**
 * Články Sprievodcu. Nový článok = súbor v `sk/` aj `cs/` + jeden záznam tu.
 * Kontroly (párovanie jazykov, dĺžka, slugy, súvisiace články) sú v src/__tests__/guide-content.test.ts.
 */
export const ARTICLES: readonly Article[] = [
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
