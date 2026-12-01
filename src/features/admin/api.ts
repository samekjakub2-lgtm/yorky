'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { z } from '@/lib/zod';

import { createClient } from '@/lib/supabase/client';

export const TotpCodeSchema = z.string().regex(/^\d{6}$/);

export type MfaState =
  | { kind: 'verify'; factorId: string }
  | { kind: 'enroll'; factorId: string; qrCode: string; secret: string };

/**
 * Stav 2-krokového overenia: existujúci overený TOTP faktor → zadať kód; inak nový faktor
 * (QR kód). Nedokončené (neoverené) faktory z predošlých pokusov najprv zmaže.
 */
export function useMfaState() {
  return useQuery({
    queryKey: ['admin', 'mfa'],
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
    queryFn: async (): Promise<MfaState> => {
      const supabase = createClient();
      const { data, error } = await supabase.auth.mfa.listFactors();
      if (error) throw error;
      const verified = data.totp.find((f) => f.status === 'verified');
      if (verified) return { kind: 'verify', factorId: verified.id };

      for (const factor of data.all) {
        if (factor.factor_type === 'totp' && factor.status === 'unverified') {
          await supabase.auth.mfa.unenroll({ factorId: factor.id });
        }
      }
      const { data: enrolled, error: enrollError } = await supabase.auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: 'Yorky admin',
      });
      if (enrollError) throw enrollError;
      return {
        kind: 'enroll',
        factorId: enrolled.id,
        qrCode: enrolled.totp.qr_code,
        secret: enrolled.totp.secret,
      };
    },
  });
}

/** Overí kód – session sa zmení na aal2 (cookies obnoví Supabase klient). */
export function useVerifyMfa() {
  return useMutation({
    mutationFn: async ({ factorId, code }: { factorId: string; code: string }) => {
      const { error } = await createClient().auth.mfa.challengeAndVerify({
        factorId,
        code: TotpCodeSchema.parse(code.trim()),
      });
      if (error) throw error;
    },
  });
}
