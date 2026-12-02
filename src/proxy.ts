import { createServerClient } from '@supabase/ssr';
import { type NextRequest, NextResponse } from 'next/server';

import { publicEnv } from '@/lib/env';
import { CONTENT_LOCALE_HEADER, contentLocaleForPath } from '@/features/seo/paths';
import { buildCsp, createNonce, CSP_HEADER } from '@/lib/security/csp';
import { isIndexable, NOINDEX_HEADER, requiresSignIn, SIGN_IN_PATH } from '@/lib/route-access';

const CALLBACK_PATH = '/auth/callback';
/** Stránky pre neprihlásených – prihláseného z nich pošleme do aplikácie. */
const PUBLIC_PATHS = [SIGN_IN_PATH, CALLBACK_PATH];
// Úvodná stránka, verejný obsah (Sprievodca, mestá) a právne stránky sú otvorené pre všetkých; neznáme adresy dostanú 404
// (src/lib/route-access.ts).

/** Obnoví Supabase session v cookies a chráni rozhranie aplikácie. */
export async function proxy(request: NextRequest) {
  // Verejný obsah (Sprievodca, mestá, /cs) má jazyk daný URL, nie cookie – kvôli hreflang.
  // Hlavičku vždy prepíšeme, aby ju nikto nemohol podvrhnúť.
  const contentLocale = contentLocaleForPath(request.nextUrl.pathname);
  if (contentLocale) request.headers.set(CONTENT_LOCALE_HEADER, contentLocale);
  else request.headers.delete(CONTENT_LOCALE_HEADER);

  // Prísna CSP s nonce pre túto požiadavku. Next.js ju prečíta z hlavičky požiadavky
  // a nonce pridá k svojim skriptom a inline štýlom (src/lib/security/csp.ts).
  const csp = buildCsp({
    nonce: createNonce(),
    supabaseUrl: publicEnv.NEXT_PUBLIC_SUPABASE_URL,
    isDev: process.env.NODE_ENV === 'development',
  });
  request.headers.set(CSP_HEADER, csp);

  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    publicEnv.NEXT_PUBLIC_SUPABASE_URL,
    publicEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (cookiesToSet, headers) => {
          for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
          response = NextResponse.next({ request });
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }
          for (const [key, value] of Object.entries(headers ?? {})) {
            response.headers.set(key, value);
          }
        },
      },
    },
  );

  // Ak Supabase presmeruje odkaz z e-mailu na Site URL (napr. `/?code=…`) namiesto
  // `/auth/callback`, prepošli kód tam – inak by ho presmerovanie na /sign-in stratilo.
  const { pathname, searchParams } = request.nextUrl;
  if (pathname !== CALLBACK_PATH && (searchParams.has('code') || searchParams.has('error_code'))) {
    const url = request.nextUrl.clone();
    url.pathname = CALLBACK_PATH;
    return finalize(NextResponse.redirect(url), pathname, csp);
  }

  const { data } = await supabase.auth.getClaims();
  const isSignedIn = !!data?.claims.sub;
  const isPublic = PUBLIC_PATHS.some((p) => pathname.startsWith(p));

  if (!isSignedIn && requiresSignIn(pathname)) {
    return finalize(NextResponse.redirect(new URL(SIGN_IN_PATH, request.url)), pathname, csp);
  }
  if (isSignedIn && isPublic) {
    return finalize(NextResponse.redirect(new URL('/discover', request.url)), pathname, csp);
  }
  return finalize(response, pathname, csp);
}

function finalize(response: NextResponse, pathname: string, csp: string): NextResponse {
  response.headers.set(CSP_HEADER, csp);
  if (!isIndexable(pathname)) response.headers.set(NOINDEX_HEADER.name, NOINDEX_HEADER.value);
  return response;
}

export const config = {
  // Vynechaj statické súbory, PWA súbory a webhooky.
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|icons/|brand/|manifest.webmanifest|robots.txt|sitemap.xml|og/|serwist/|api/stripe/webhook).*)',
  ],
};
