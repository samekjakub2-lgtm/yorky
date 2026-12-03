'use client';

import { useMutation } from '@tanstack/react-query';
import { useLocale } from 'next-intl';

import { PASSWORD_SET_KEY, PasswordSchema } from '@/features/auth/password';
import { syncLanguageAfterSignIn } from '@/features/locale/actions';
import { createClient } from '@/lib/supabase/client';
import { z } from '@/lib/zod';

export const EmailSchema = z.email();
// Supabase vie posielať kód s 6 až 10 číslicami (nastavenie „Email OTP Length“).
export const OtpSchema = z.string().regex(/^\d{6,10}$/);

/**
 * Jazyk z účtu po prihlásení – iba doplnok. Prihlásenie už prebehlo, takže chyba tu nesmie
 * zhodiť celú mutáciu (formulár by hlásil „zlé údaje“ / „kód vypršal“, hoci session existuje
 * a opakované overenie už spotrebovaného kódu by naozaj zlyhalo).
 */
async function syncLanguageQuietly(): Promise<void> {
  try {
    await syncLanguageAfterSignIn();
  } catch {
    // Jazyk sa zosynchronizuje pri ďalšom prihlásení alebo cez prepínač.
  }
}

function normalizeEmail(email: string): string {
  return EmailSchema.parse(email.trim().toLowerCase());
}

/** Prihlásenie e-mailom a heslom (bežné prihlásenie po registrácii). */
export function usePasswordSignIn() {
  return useMutation({
    mutationFn: async ({ email, password }: { email: string; password: string }) => {
      const { error } = await createClient().auth.signInWithPassword({
        email: normalizeEmail(email),
        password,
      });
      if (error) throw error;
      // Jazyk uložený v účte (napr. zvolený na inom zariadení) prepíše cookie.
      await syncLanguageQuietly();
    },
  });
}

/** Kód z e-mailu – iba pri registrácii a pri zabudnutom hesle. */
export function useSendOtp() {
  const locale = useLocale();
  return useMutation({
    mutationFn: async (email: string) => {
      const { error } = await createClient().auth.signInWithOtp({
        email: normalizeEmail(email),
        options: {
          shouldCreateUser: true,
          // Ak e-mail obsahuje odkaz namiesto kódu, vráti používateľa sem (PKCE).
          emailRedirectTo: `${window.location.origin}/auth/callback`,
          // Jazyk e-mailu: šablóny Supabase Auth čítajú {{ .Data.locale }} (iba pri novom účte).
          data: { locale },
        },
      });
      if (error) throw error;
    },
  });
}

export function useVerifyOtp() {
  return useMutation({
    mutationFn: async ({ email, token }: { email: string; token: string }) => {
      const { error } = await createClient().auth.verifyOtp({
        email: normalizeEmail(email),
        token: OtpSchema.parse(token.trim()),
        type: 'email',
      });
      if (error) throw error;
      await syncLanguageQuietly();
    },
  });
}

/** Nastaví (alebo zmení) heslo prihláseného používateľa a obnoví JWT s príznakom. */
export function useSetPassword() {
  return useMutation({
    mutationFn: async (password: string) => {
      const supabase = createClient();
      const { error } = await supabase.auth.updateUser({
        password: PasswordSchema.parse(password),
        data: { [PASSWORD_SET_KEY]: true },
      });
      if (error) throw error;
      // Server číta príznak z JWT (getClaims) – bez obnovy by ho ešte nevidel.
      const { error: refreshError } = await supabase.auth.refreshSession();
      if (refreshError) throw refreshError;
    },
  });
}

/** Kód chyby zo Supabase Auth (napr. `invalid_credentials`, `weak_password`). */
export function authErrorCode(err: unknown): string | undefined {
  if (typeof err !== 'object' || err === null) return undefined;
  if ('status' in err && err.status === 429) return 'rate_limited';
  return 'code' in err && typeof err.code === 'string' ? err.code : undefined;
}
