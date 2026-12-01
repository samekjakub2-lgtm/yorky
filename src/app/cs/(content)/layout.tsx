import type { ReactNode } from 'react';

import { PublicShell } from '@/features/seo/public-shell';

/** Verejný obsah (Sprievodca, mestá) – bez prihlásenia, indexovateľný. */
export default function PublicContentLayout({ children }: { children: ReactNode }) {
  return <PublicShell>{children}</PublicShell>;
}
