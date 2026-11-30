import { describe, expect, it } from 'vitest';

import { isIndexable, requiresSignIn } from '@/lib/route-access';

describe('requiresSignIn', () => {
  it.each([
    '/discover',
    '/likes',
    '/chat/abc',
    '/profile/sukromie',
    '/onboarding',
    '/suhlas',
    '/api/me/export',
  ])('presmeruje neprihláseného z %s', (path) => expect(requiresSignIn(path)).toBe(true));

  it.each(['/admin', '/admin/reports', '/neexistuje', '/discovery-x', '/chatbot', '/'])(
    '%s nepresmeruje (dostane bežnú stránku alebo 404)',
    (path) => expect(requiresSignIn(path)).toBe(false),
  );
});

describe('isIndexable', () => {
  it('indexovať sa smú iba právne stránky', () => {
    expect(isIndexable('/podmienky')).toBe(true);
    expect(isIndexable('/sukromie')).toBe(true);
    expect(isIndexable('/kontakt')).toBe(true);
    expect(isIndexable('/')).toBe(false);
    expect(isIndexable('/admin')).toBe(false);
    expect(isIndexable('/discover')).toBe(false);
  });
});
