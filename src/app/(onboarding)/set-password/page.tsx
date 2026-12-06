import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

import { ScreenBackdrop } from '@/components/screen-backdrop';
import { BrandMark } from '@/components/brand-mark';
import { Button } from '@/components/button';
import { signOut } from '@/features/auth/actions';
import { SetPasswordForm } from '@/features/auth/set-password-form';
import { getAuthUser } from '@/lib/supabase/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('setPassword');
  return { title: t('title') };
}

/** Po overení e-mailu kódom (registrácia, zabudnuté heslo) si používateľ nastaví heslo. */
export default async function SetPasswordPage() {
  const user = await getAuthUser();
  if (!user) redirect('/sign-in');

  const t = await getTranslations('setPassword');
  const tProfile = await getTranslations('profile');
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-6 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      <ScreenBackdrop variant="welcome" inApp={false} />
      <BrandMark />
      <h1 className="text-3xl leading-tight font-extrabold tracking-tight">
        {user.passwordSet ? t('titleChange') : t('title')}
      </h1>
      <p className="text-muted">{user.passwordSet ? t('subtitleChange') : t('subtitle')}</p>
      <SetPasswordForm canSkip={user.passwordSet} />
      <form action={signOut}>
        <Button type="submit" variant="secondary">
          {tProfile('signOut')}
        </Button>
      </form>
    </main>
  );
}
