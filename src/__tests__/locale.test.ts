import { describe, expect, it } from 'vitest';

import { localeFromAcceptLanguage, planLanguageSync, resolveLocale } from '@/i18n/config';

describe('localeFromAcceptLanguage', () => {
  it('čeština z cs-CZ', () =>
    expect(localeFromAcceptLanguage('cs-CZ,cs;q=0.9,en;q=0.8')).toBe('cs'));
  it('slovenčina má prednosť podľa q', () =>
    expect(localeFromAcceptLanguage('en;q=0.9,sk;q=0.8,cs;q=0.5')).toBe('sk'));
  it('nepodporovaný jazyk → null', () => expect(localeFromAcceptLanguage('de-DE,en')).toBeNull());
  it('prázdna hlavička → null', () => expect(localeFromAcceptLanguage(null)).toBeNull());
});

describe('resolveLocale – priorita jazyka', () => {
  it('ručná voľba (cookie) má prednosť pred jazykom prehliadača', () => {
    expect(resolveLocale({ cookie: 'sk', acceptLanguage: 'cs-CZ,cs;q=0.9' })).toBe('sk');
    expect(resolveLocale({ cookie: 'cs', acceptLanguage: 'sk-SK,sk;q=0.9' })).toBe('cs');
  });
  it('bez ručnej voľby rozhodne prehliadač, inak slovenčina', () => {
    expect(resolveLocale({ acceptLanguage: 'cs-CZ' })).toBe('cs');
    expect(resolveLocale({ acceptLanguage: 'de-DE,en' })).toBe('sk');
    expect(resolveLocale({})).toBe('sk');
  });
  it('neplatná cookie sa ignoruje', () =>
    expect(resolveLocale({ cookie: 'de', acceptLanguage: 'cs' })).toBe('cs'));
  it('URL verejného obsahu (/cs…) vyhráva aj nad ručnou voľbou – kvôli hreflang', () =>
    expect(resolveLocale({ contentLocale: 'cs', cookie: 'sk' })).toBe('cs'));
});

describe('planLanguageSync – po prihlásení', () => {
  it('jazyk z účtu prepíše cookie na novom zariadení', () =>
    expect(planLanguageSync({ accountPreference: 'cs', deviceCookie: 'sk' })).toEqual({
      setCookie: 'cs',
      saveToAccount: null,
    }));
  it('zhodný jazyk – nič sa nemení', () =>
    expect(planLanguageSync({ accountPreference: 'cs', deviceCookie: 'cs' })).toEqual({
      setCookie: null,
      saveToAccount: null,
    }));
  it('účet bez voľby prevezme ručnú voľbu zariadenia', () =>
    expect(planLanguageSync({ accountPreference: null, deviceCookie: 'cs' })).toEqual({
      setCookie: null,
      saveToAccount: 'cs',
    }));
  it('bez voľby v účte aj na zariadení – automatický jazyk', () =>
    expect(planLanguageSync({ accountPreference: null, deviceCookie: undefined })).toEqual({
      setCookie: null,
      saveToAccount: null,
    }));
});
