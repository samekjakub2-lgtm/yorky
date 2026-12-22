/**
 * Jediné miesto pre údaje prevádzkovateľa a verzie právnych dokumentov.
 * Čerpajú z neho stránky /podmienky, /sukromie, /kontakt, súhlasy pri registrácii
 * (audit trail v `public.user_consents`) aj export dát.
 *
 * Iba verejné údaje – žiadne tajomstvá. Modul nemá importy, aby ho mohol načítať
 * aj `next.config.ts` (varovanie pri builde, kým ostávajú zástupné texty).
 */

/**
 * Verzia = dátum účinnosti dokumentu (RRRR-MM-DD). Zvýšenie verzie vyžiada od
 * všetkých prihlásených používateľov nový súhlas (obrazovka /suhlas).
 */
export const TERMS_VERSION = '2026-12-09';
export const PRIVACY_VERSION = '2026-12-23';
/**
 * Verzia textu súhlasu so spracovaním overovacej selfie (obrazovka Overiť profil). Zapisuje sa
 * do user_consents (druh verification_selfie) pri každej žiadosti. Zvýš pri zmene textu súhlasu.
 */
export const VERIFICATION_CONSENT_VERSION = '2026-12-01';

const PLACEHOLDER_PREFIX = '[DOPLNIŤ:';

/** Údaje prevádzkovateľa – doplň pred spustením platieb (Stripe ich kontroluje). */
export const OPERATOR = {
  name: '[DOPLNIŤ: Názov firmy / Meno SZČO]',
  address: '[DOPLNIŤ: Sídlo]',
  companyId: '[DOPLNIŤ: IČO]',
  taxId: '[DOPLNIŤ: DIČ / IČ DPH]',
  registration: '[DOPLNIŤ: Zápis v OR/ŽR]',
} as const;

/** Kontakty – podpora, žiadosti podľa GDPR a kontaktné miesto podľa DSA. */
export const CONTACT = {
  supportEmail: 'podpora@yorky.sk',
} as const;

export const SITE_URL = 'https://www.yorky.sk';

/** Verejné právne stránky – dostupné bez prihlásenia a indexovateľné. */
export const LEGAL_PATHS = {
  terms: '/podmienky',
  privacy: '/sukromie',
  contact: '/kontakt',
} as const;

/**
 * Sprostredkovatelia a príjemcovia údajov (tabuľka v zásadách ochrany súkromia).
 * `key` odkazuje na preklad `legalPrivacy.processors.<key>` (účel a údaje).
 */
export const PROCESSORS = [
  { key: 'supabase', name: 'Supabase Inc.', location: 'EU_IE' },
  { key: 'cloudflare', name: 'Cloudflare, Inc.', location: 'EU' },
  { key: 'vercel', name: 'Vercel Inc.', location: 'EU_IE' },
  { key: 'stripe', name: 'Stripe Payments Europe, Ltd.', location: 'EU_IE' },
  { key: 'resend', name: 'Resend, Inc.', location: 'US' },
  { key: 'push', name: 'Apple, Google, Mozilla, Microsoft', location: 'GLOBAL' },
] as const;

export type ProcessorLocation = (typeof PROCESSORS)[number]['location'];

/** Hodnoty, ktoré sa dosádzajú do prekladov právnych textov. */
export const LEGAL_VALUES = {
  operatorName: OPERATOR.name,
  operatorAddress: OPERATOR.address,
  operatorCompanyId: OPERATOR.companyId,
  operatorTaxId: OPERATOR.taxId,
  operatorRegistration: OPERATOR.registration,
  supportEmail: CONTACT.supportEmail,
  siteUrl: SITE_URL,
} as const;

/** Polia, ktoré ešte treba doplniť (build pri nich vypíše varovanie). */
export function missingOperatorFields(): string[] {
  return Object.entries(OPERATOR)
    .filter(([, value]) => value.startsWith(PLACEHOLDER_PREFIX))
    .map(([key]) => key);
}

/** Súhlasy, ktoré aplikácia vyžaduje, a verzia dokumentu, ku ktorej patria. */
export const REQUIRED_CONSENTS = {
  age_18: TERMS_VERSION,
  terms: TERMS_VERSION,
  privacy: PRIVACY_VERSION,
  sensitive_data: PRIVACY_VERSION,
} as const;

export type ConsentKind = keyof typeof REQUIRED_CONSENTS;

/** Má používateľ súhlasy k aktuálnym verziám dokumentov? */
export function hasCurrentConsents(rows: readonly { kind: string; version: string }[]): boolean {
  return (Object.entries(REQUIRED_CONSENTS) as [ConsentKind, string][]).every(([kind, version]) =>
    rows.some((row) => row.kind === kind && row.version === version),
  );
}
