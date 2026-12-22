'use client';

import { ErrorView } from '@/features/errors/error-view';

/** Chyba obrazovky v appke – navigácia ostane, dá sa prejsť inam. */
export default function ErrorPage({ retry }: { retry: () => void }) {
  return <ErrorView retry={retry} />;
}
