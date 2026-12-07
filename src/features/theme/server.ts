import 'server-only';

import { cookies } from 'next/headers';

import { resolveTheme, type Theme, THEME_COOKIE, THEME_COOKIE_MAX_AGE } from './theme';

/** Téma tohto zariadenia z cookie (bez cookie tmavá). */
export async function readTheme(): Promise<Theme> {
  return resolveTheme((await cookies()).get(THEME_COOKIE)?.value);
}

export async function writeTheme(theme: Theme): Promise<void> {
  (await cookies()).set(THEME_COOKIE, theme, {
    path: '/',
    maxAge: THEME_COOKIE_MAX_AGE,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    httpOnly: true,
  });
}
