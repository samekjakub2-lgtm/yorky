import 'server-only';

import { cookies } from 'next/headers';

import { isLocale, type Locale, LOCALE_COOKIE, LOCALE_COOKIE_MAX_AGE } from '@/i18n/config';
import type { createClient } from '@/lib/supabase/server';

type ServerClient = Awaited<ReturnType<typeof createClient>>;

/** Ručná voľba jazyka na tomto zariadení (cookie nastavuje iba prepínač a synchronizácia). */
export async function readDeviceLocale(): Promise<Locale | null> {
  const value = (await cookies()).get(LOCALE_COOKIE)?.value;
  return isLocale(value) ? value : null;
}

export async function writeDeviceLocale(locale: Locale): Promise<void> {
  (await cookies()).set(LOCALE_COOKIE, locale, {
    path: '/',
    maxAge: LOCALE_COOKIE_MAX_AGE,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    httpOnly: true,
  });
}

/**
 * Uloží jazyk do účtu: profiles.preferred_language (push notifikácie, iné zariadenia)
 * a user_metadata.locale (šablóny e-mailov Supabase Auth). Profil pred onboardingom
 * ešte neexistuje – update vtedy nič nezmení a jazyk zapíše onboarding.
 */
export async function saveAccountLocale(
  supabase: ServerClient,
  userId: string,
  locale: Locale,
): Promise<{ code?: string } | null> {
  const { error } = await supabase
    .from('profiles')
    .update({ preferred_language: locale })
    .eq('id', userId);
  if (error) return error;
  const { data } = await supabase.auth.getClaims();
  const metadata: unknown = data?.claims.user_metadata;
  const current =
    typeof metadata === 'object' && metadata !== null && 'locale' in metadata
      ? metadata.locale
      : null;
  if (current !== locale) {
    const { error: authError } = await supabase.auth.updateUser({ data: { locale } });
    if (authError) return { code: authError.code };
  }
  return null;
}
