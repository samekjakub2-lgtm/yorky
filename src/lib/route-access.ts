import { LEGAL_PATHS } from '@/config/legal';
import { isPublicContentPath } from '@/features/seo/paths';

export const SIGN_IN_PATH = '/sign-in';
export const SUSPENDED_PATH = '/ucet-pozastaveny';
export const AUTH_CALLBACK_PATH = '/auth/callback';

/** Stránky pre neprihlásených – prihláseného z nich pošleme do aplikácie. */
const SIGNED_OUT_PATHS = [SIGN_IN_PATH, AUTH_CALLBACK_PATH];

/**
 * Poslať prihláseného z tejto požiadavky do aplikácie? Iba pri bežnom načítaní stránky (GET/HEAD).
 * POST na /sign-in je Server Action volaná hneď po prihlásení (napr. `syncLanguageAfterSignIn`) –
 * presmerovanie by ju rozbilo a formulár by ukázal chybu, hoci prihlásenie prebehlo.
 */
export function redirectsSignedInUser(pathname: string, method: string): boolean {
  if (method !== 'GET' && method !== 'HEAD') return false;
  return SIGNED_OUT_PATHS.some((p) => pathname.startsWith(p));
}

/**
 * Časti aplikácie, z ktorých neprihláseného pošleme na prihlásenie. Všetky ostatné adresy
 * (aj neexistujúce) dostanú bežnú stránku 404 – vďaka tomu sa interné stránky (napr. admin
 * panel) nedajú odlíšiť od neexistujúcich.
 */
export const SIGN_IN_REQUIRED_PREFIXES = [
  '/discover',
  '/swipe',
  '/likes',
  '/chat',
  '/profile',
  '/onboarding',
  '/set-password',
  '/suhlas',
  SUSPENDED_PATH,
  '/api/me',
] as const;

function matchesPrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

/** Má sa neprihlásený z tejto adresy presmerovať na /sign-in? */
export function requiresSignIn(pathname: string): boolean {
  return SIGN_IN_REQUIRED_PREFIXES.some((prefix) => matchesPrefix(pathname, prefix));
}

/**
 * Indexovať vyhľadávačmi sa smie iba úvodka, verejný obsah (Sprievodca, mestá, `/cs`) a právne
 * stránky. Hlavička `X-Robots-Tag: noindex` ide na všetky ostatné – keby išla iba na admin,
 * prezrádzala by jeho existenciu.
 */
export function isIndexable(pathname: string): boolean {
  return (
    pathname === '/' ||
    isPublicContentPath(pathname) ||
    (Object.values(LEGAL_PATHS) as string[]).includes(pathname)
  );
}

export const NOINDEX_HEADER = { name: 'X-Robots-Tag', value: 'noindex, nofollow' } as const;
