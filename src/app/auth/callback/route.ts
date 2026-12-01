import { type NextRequest, NextResponse } from 'next/server';

import { syncLanguageAfterSignIn } from '@/features/locale/actions';
import { createClient } from '@/lib/supabase/server';
import { z } from '@/lib/zod';

const CodeSchema = z.string().min(1).max(512);

/**
 * Prihlásenie odkazom z e-mailu (PKCE). Supabase presmeruje sem s `?code=…`,
 * ktorý vymeníme za session v cookies. Funguje iba v tom istom prehliadači,
 * v ktorom si používateľ odkaz vyžiadal (code verifier je v jeho cookie).
 */
export async function GET(request: NextRequest) {
  const code = CodeSchema.safeParse(request.nextUrl.searchParams.get('code'));
  if (code.success) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code.data);
    // Odkaz z e-mailu = registrácia alebo zabudnuté heslo → nastavenie hesla.
    if (!error) await syncLanguageAfterSignIn();
    if (!error) return NextResponse.redirect(new URL('/set-password', request.url));
  }
  return NextResponse.redirect(new URL('/sign-in?error=link', request.url));
}
