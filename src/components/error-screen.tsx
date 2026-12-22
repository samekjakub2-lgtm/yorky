import type { ReactNode } from 'react';

import { EmptyState } from '@/components/empty-state';
import { QuietStreetIllustration } from '@/components/illustrations';

/** Celá obrazovka s vysvetlením a akciami – 404 a neočakávané chyby. */
export function ErrorScreen({
  title,
  body,
  children,
}: {
  title: string;
  body: string;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto flex min-h-[80dvh] max-w-md flex-col justify-center pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      <h1 className="sr-only">{title}</h1>
      <EmptyState
        illustration={<QuietStreetIllustration />}
        title={title}
        body={body}
        action={<div className="flex flex-col gap-2">{children}</div>}
      />
    </div>
  );
}
