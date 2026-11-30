'use client';

import { useMutation, useQuery } from '@tanstack/react-query';

import { fileNameFromDisposition, saveFile } from '@/lib/platform/download';
import { createClient } from '@/lib/supabase/client';

export const legalKeys = {
  myConsents: ['legal', 'consents', 'mine'] as const,
};

/** Vlastné súhlasy (RLS: iba vlastné riadky), najnovšie prvé. */
export function useMyConsents() {
  return useQuery({
    queryKey: legalKeys.myConsents,
    queryFn: async () => {
      const { data, error } = await createClient()
        .from('user_consents')
        .select('kind, version, created_at')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data;
    },
  });
}

export class ExportError extends Error {
  constructor(readonly code: 'rate_limited' | 'failed') {
    super(code);
  }
}

/** Stiahne GDPR export (ZIP). Nič z neho neostáva v cache – iba jednorazový Blob. */
export function useDataExport() {
  return useMutation({
    mutationFn: async () => {
      const response = await fetch('/api/me/export', { cache: 'no-store' });
      if (response.status === 429) throw new ExportError('rate_limited');
      // Neprihlásený dostane presmerovanie na HTML stránku – to nie je export.
      if (!response.ok || response.headers.get('content-type') !== 'application/zip') {
        throw new ExportError('failed');
      }
      const fileName = fileNameFromDisposition(
        response.headers.get('content-disposition'),
        'yorky-export.zip',
      );
      saveFile(await response.blob(), fileName);
    },
  });
}
