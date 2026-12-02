'use client';

import { useEffect, useState } from 'react';

/** Dočasné blob: URL (náhľad fotky, hlasovka); po zmene alebo zavretí sa uvoľní. */
export function useObjectUrl(blob: Blob | null): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!blob) return;
    const objectUrl = URL.createObjectURL(blob);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- synchronizácia s externým blob: URL
    setUrl(objectUrl);
    return () => {
      URL.revokeObjectURL(objectUrl);
      setUrl(null);
    };
  }, [blob]);
  return url;
}
