import type { City } from '@/features/cities/types';
import type { Locale } from '@/i18n/config';

import { banskaBystrica } from './banska-bystrica';
import { bratislava } from './bratislava';
import { brno } from './brno';
import { kosice } from './kosice';
import { nitra } from './nitra';
import { olomouc } from './olomouc';
import { ostrava } from './ostrava';
import { plzen } from './plzen';
import { praha } from './praha';
import { presov } from './presov';
import { trencin } from './trencin';
import { trnava } from './trnava';
import { zilina } from './zilina';

/**
 * Lokálne stránky miest (/mesta/[slug], /cs/mesta/[slug]). Každé mesto má vlastný text
 * v oboch jazykoch – kontroly v src/__tests__/cities-content.test.ts.
 */
export const CITIES: readonly City[] = [
  bratislava,
  kosice,
  zilina,
  banskaBystrica,
  nitra,
  trnava,
  presov,
  trencin,
  praha,
  brno,
  ostrava,
  plzen,
  olomouc,
];

/** Dátum poslednej úpravy textov miest (sitemap). */
export const CITIES_UPDATED_AT = '2026-12-01';

/** Mestá v pätičke úvodky – podľa jazyka najprv domáce. */
export const FOOTER_CITIES: Record<Locale, readonly string[]> = {
  sk: ['bratislava', 'kosice', 'zilina', 'banska-bystrica'],
  cs: ['praha', 'brno', 'ostrava', 'plzen'],
};
