import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

import { ScreenBackdrop } from '@/components/screen-backdrop';
import { BrandMark } from '@/components/brand-mark';
import { Button } from '@/components/button';
import { CONTACT } from '@/config/legal';
import { signOut } from '@/features/auth/actions';
import { isMyAccountBanned } from '@/features/safety/queries';
import { getAuthUser } from '@/lib/supabase/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('safety.suspended');
  return { title: t('title') };
}

/**
 * Zabanovaný účet: databáza mu už nič nedovolí (ban je v private.is_blocked_with),
 * tu sa iba dozvie prečo nič nefunguje a kam sa obrátiť (aj kvôli exportu a výmazu údajov).
 */
export default async function SuspendedPage() {
  const user = await getAuthUser();
  if (!user) redirect('/sign-in');
  if (!(await isMyAccountBanned())) redirect('/discover');

  const t = await getTranslations('safety.suspended');
  const tProfile = await getTranslations('profile');
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-6 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      <ScreenBackdrop variant="welcome" inApp={false} />
      <BrandMark />
      <h1 className="text-3xl leading-tight font-extrabold tracking-tight">{t('title')}</h1>
      <p className="text-muted">{t('body')}</p>
      <p className="text-muted">{t('contact', { email: CONTACT.supportEmail })}</p>
      <form action={signOut}>
        <Button type="submit" variant="secondary">
          {tProfile('signOut')}
        </Button>
      </form>
    </main>
  );
}
