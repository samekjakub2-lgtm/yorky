import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { getStaffSession } from '@/features/admin/guard';

export async function generateMetadata(): Promise<Metadata> {
  // Bez oprávnenia nesmie názov interného panelu prezradiť ani <title> stránky 404.
  if (!(await getStaffSession())) return {};
  const t = await getTranslations('admin');
  return { title: t('metaTitle'), robots: { index: false, follow: false } };
}

/**
 * Interná správa. Neprihlásený aj bežný používateľ dostane tú istú 404 ako na neexistujúcej
 * adrese – panel sa neprezrádza a nikde v appke naň nevedie odkaz. Rolu overuje databáza.
 */
export default async function AdminRootLayout({ children }: { children: ReactNode }) {
  if (!(await getStaffSession())) notFound();
  return (
    <div className="min-h-dvh pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      {children}
    </div>
  );
}
