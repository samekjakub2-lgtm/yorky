'use client';

import { useTranslations } from 'next-intl';

import { parseStatusPreset } from '@/features/status/schemas';

/** Text statusu na zobrazenie: predvoľba v jazyku čitateľa, inak vlastný text. */
export function useStatusLabel() {
  const t = useTranslations('status.presets');
  return (preset: string | null | undefined, text: string | null | undefined): string | null => {
    const known = parseStatusPreset(preset);
    if (known) return t(known);
    return text?.trim() ? text : null;
  };
}
