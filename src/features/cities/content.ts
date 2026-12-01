import { CITIES, CITIES_UPDATED_AT, FOOTER_CITIES } from '../../../content/cities';
import type { Locale } from '@/i18n/config';

import type { City } from './types';

export { CITIES, CITIES_UPDATED_AT, FOOTER_CITIES };

export function findCity(slug: string): City | undefined {
  return CITIES.find((city) => city.slug === slug);
}

/** Mestá do pätičky úvodky – podľa jazyka najprv domáce. */
export function footerCities(locale: Locale): City[] {
  return FOOTER_CITIES[locale].map((slug) => findCity(slug)).filter((c): c is City => !!c);
}
