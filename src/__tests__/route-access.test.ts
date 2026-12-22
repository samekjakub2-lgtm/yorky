import { describe, expect, it } from 'vitest';

import { isIndexable, redirectsSignedInUser, requiresSignIn } from '@/lib/route-access';

describe('requiresSignIn', () => {
  it.each([
    '/discover',
    '/swipe',
    '/likes',
    '/chat/abc',
    '/profile/sukromie',
    '/onboarding',
    '/onboarding/kroky',
    '/suhlas',
    '/api/me/export',
  ])('presmeruje neprihláseného z %s', (path) => expect(requiresSignIn(path)).toBe(true));

  it.each(['/admin', '/admin/reports', '/neexistuje', '/discovery-x', '/chatbot', '/swiper', '/'])(
    '%s nepresmeruje (dostane bežnú stránku alebo 404)',
    (path) => expect(requiresSignIn(path)).toBe(false),
  );
});

describe('isIndexable', () => {
  it.each([
    '/',
    '/podmienky',
    '/sukromie',
    '/kontakt',
    '/sprievodca',
    '/sprievodca/clanok',
    '/mesta/bratislava',
    '/cs',
    '/cs/pruvodce/clanek',
    '/cs/mesta/praha',
  ])('%s sa smie indexovať', (path) => expect(isIndexable(path)).toBe(true));

  it.each([
    '/admin',
    '/admin/users',
    '/discover',
    '/chat/abc',
    '/sign-in',
    '/api/me/export',
    '/csx',
    '/odhlasit-emaily',
  ])('%s sa neindexuje', (path) => expect(isIndexable(path)).toBe(false));

  it.each(['/sprievodca', '/mesta/brno', '/cs', '/cs/pruvodce', '/odhlasit-emaily'])(
    'verejný obsah %s nevyžaduje prihlásenie',
    (path) => expect(requiresSignIn(path)).toBe(false),
  );
});

describe('redirectsSignedInUser', () => {
  it.each([
    ['/sign-in', 'GET'],
    ['/sign-in', 'HEAD'],
    ['/auth/callback', 'GET'],
  ])('prihláseného z %s (%s) pošle do aplikácie', (path, method) =>
    expect(redirectsSignedInUser(path, method)).toBe(true),
  );

  // Server Action po prihlásení (syncLanguageAfterSignIn) ide POST-om na /sign-in – presmerovanie
  // by ju rozbilo a formulár by ukázal chybu, hoci prihlásenie prebehlo.
  it.each([
    ['/sign-in', 'POST'],
    ['/discover', 'GET'],
    ['/', 'GET'],
  ])('%s (%s) nepresmeruje', (path, method) =>
    expect(redirectsSignedInUser(path, method)).toBe(false),
  );
});
