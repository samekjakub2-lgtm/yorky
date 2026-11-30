import { createServerClient } from '@supabase/ssr';
import { type NextRequest, NextResponse } from 'next/server';

import { LEGAL_PATHS } from '@/config/legal';
import { publicEnv } from '@/lib/env';

const CALLBACK_PATH = '/auth/callback';
const PUBLIC_PATHS = ['/sign-in', CALLBACK_PATH];
/** Úvodná stránka je verejná; prihláseného presmeruje do aplikácie sama (`src/app/page.tsx`). */
const LANDING_PATH = '/';
/** Právne stránky vidí každý – prihlásený aj neprihlásený (Stripe review, odkazy z registrácie). */
const OPEN_PATHS: string[] = [LANDING_PATH, ...Object.values(LEGAL_PATHS)];

/** Obnoví Supabase session v cookies a chráni rozhranie aplikácie. */
export async function proxy(request: NextRequest) {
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
    return NextResponse.redirect(url);
  }

  const { data } = await supabase.auth.getClaims();
  const isSignedIn = !!data?.claims.sub;
  const isPublic = PUBLIC_PATHS.some((p) => pathname.startsWith(p));

  if (!isSignedIn && !isPublic && !OPEN_PATHS.includes(pathname)) {
    return NextResponse.redirect(new URL('/sign-in', request.url));
  }
  if (isSignedIn && isPublic) {
    return NextResponse.redirect(new URL('/discover', request.url));
  }
  return response;
}

export const config = {
  // Vynechaj statické súbory, PWA súbory a webhooky.
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|icons/|manifest.webmanifest|robots.txt|sitemap.xml|serwist/|api/stripe/webhook).*)',
  ],
};
