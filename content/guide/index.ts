import type { Article } from '@/features/guide/types';

import { photosLocationCs } from './cs/co-prozrazuji-fotky-a-poloha';
import { firstDateCs } from './cs/bezpecna-prvni-schuzka-checklist';
import { photosLocationSk } from './sk/co-prezradzaju-fotky-a-poloha';
import { firstDateSk } from './sk/bezpecne-prve-stretnutie-checklist';

/**
 * Články Sprievodcu. Nový článok = súbor v `sk/` aj `cs/` + jeden záznam tu.
 * Kontroly (párovanie jazykov, dĺžka, slugy, súvisiace články) sú v src/__tests__/guide-content.test.ts.
 */
export const ARTICLES: readonly Article[] = [
  {
    id: 'first-date',
    category: 'safety',
    publishedAt: '2026-12-01',
    updatedAt: '2026-12-01',
    related: ['photos-location'],
    texts: { sk: firstDateSk, cs: firstDateCs },
  },
  {
    id: 'photos-location',
    category: 'safety',
    publishedAt: '2026-12-01',
    updatedAt: '2026-12-01',
    related: ['first-date'],
    texts: { sk: photosLocationSk, cs: photosLocationCs },
  },
];
