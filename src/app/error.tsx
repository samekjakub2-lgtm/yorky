'use client';

import { ErrorView } from '@/features/errors/error-view';

/** Chyba mimo prihlásenej časti (verejné stránky, prihlásenie, onboarding, správa). */
export default function ErrorPage({ retry }: { retry: () => void }) {
  return <ErrorView retry={retry} />;
}
