import type { ReactNode } from 'react';

import { PushRelease } from '@/features/push/push-release';

/** Obrazovky medzi prihlásením a aplikáciou (heslo, profil, súhlasy, pozastavený účet). */
export default function OnboardingLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <PushRelease />
      {children}
    </>
  );
}
