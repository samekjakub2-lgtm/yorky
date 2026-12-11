'use client';

import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { type ReactNode, useSyncExternalStore } from 'react';

import { BottomNav } from '@/components/bottom-nav';
import { hasAuthCookie } from '@/lib/auth-cookie';

const noop = () => () => {};

/** Prihlásený? Iba podľa prítomnosti cookie relácie v prehliadači; server vždy vykreslí verziu bez nej. */
function useSignedIn(): boolean {
  return useSyncExternalStore(
    noop,
    () => hasAuthCookie(document.cookie),
    () => false,
  );
}

/**
 * Cesta späť do appky na verejných stránkach (Sprievodca, mestá) pre prihláseného:
 * spodná lišta appky na mobile (aj v nainštalovanej PWA bez tlačidla Späť) a odkaz v hlavičke.
 * HTML zo servera je pre všetkých rovnaké (SEO, žiadna session na serveri) – lišta sa doplní až v prehliadači.
 */
export function AppReturnNav() {
  const signedIn = useSignedIn();
  if (!signedIn) return null;
  return (
    <>
      <div
        aria-hidden
        className="h-[calc(var(--bottom-nav)+env(safe-area-inset-bottom))] md:hidden"
      />
      <BottomNav />
    </>
  );
}

/** Odkaz „Späť do aplikácie“ do hlavičky verejných stránok – iba pre prihláseného. */
export function AppReturnLink() {
  const t = useTranslations('seo');
  const signedIn = useSignedIn();
  if (!signedIn) return null;
  return (
    <Link
      href="/discover"
      className="bg-accent text-on-accent inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-sm font-semibold">
      <ArrowLeft aria-hidden className="size-4" />
      {t('backToApp')}
    </Link>
  );
}

/** Obsah iba pre neprihláseného (napr. výzva na registráciu) – prihlásenému sa v prehliadači skryje. */
export function SignedOutOnly({ children }: { children: ReactNode }) {
  const signedIn = useSignedIn();
  return signedIn ? null : children;
}
