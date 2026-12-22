'use client';

import { useEffect } from 'react';

import { releasePushEndpoint } from '@/features/push/actions';
import { getPushSubscription } from '@/lib/platform/push';

/** Hneď po prihlásení (ešte pred profilom) odpojí zariadenie od účtu, ktorý tu bol predtým. */
export function PushRelease() {
  useEffect(() => {
    getPushSubscription()
      .then((subscription) =>
        subscription?.endpoint ? releasePushEndpoint(subscription.endpoint) : undefined,
      )
      .catch(() => undefined); // S hotovým profilom odber prevezme `PushSync`.
  }, []);
  return null;
}
