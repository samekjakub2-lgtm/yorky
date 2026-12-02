import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { BrandMark } from '@/components/brand-mark';
import { LegalLinks } from '@/features/legal/legal-links';
import { getAuthUser } from '@/lib/supabase/server';

/** Verejné právne stránky – bez prihlásenia, bez spodnej navigácie. */
export default async function LegalLayout({ children }: { children: ReactNode }) {
  const t = await getTranslations('legal');
  const signedIn = (await getAuthUser()) !== null;
  return (
    <div className="mx-auto flex min-h-dvh max-w-2xl flex-col px-5 pt-[calc(1rem+env(safe-area-inset-top))] pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
      <div aria-hidden className="bg-pride fixed inset-x-0 top-0 z-20 h-1" />
      <header className="mb-6 flex items-center justify-between gap-4">
        <Link href="/" aria-label={t('backHome')} className="inline-flex min-h-11 items-center">
          <BrandMark className="size-10" />
        </Link>
        <Link
          href={signedIn ? '/profile/sukromie' : '/'}
          className="inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4">
          {signedIn ? t('backApp') : t('backHome')}
        </Link>
      </header>
      <main className="flex-1">{children}</main>
      <footer className="border-foreground/10 mt-10 border-t pt-4">
        <LegalLinks className="text-muted" />
      </footer>
    </div>
  );
}
