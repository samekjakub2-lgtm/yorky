'use client';

import { useEffect } from 'react';

import { savePushSubscription } from '@/features/push/actions';
import { getPushSubscription } from '@/lib/platform/push';

/**
 * Odhlásenie zmaže odbery na serveri, ale odber v prehliadači ostane. Po ďalšom prihlásení ho
 * preto znova uložíme – upozornenia fungujú ďalej bez zapínania v nastaveniach. Kto ich vypol
 * alebo nikdy nepovolil, odber v prehliadači nemá a nič sa nestane.
 */
export function PushSync() {
  useEffect(() => {
    getPushSubscription()
      .then((subscription) => (subscription ? savePushSubscription(subscription) : undefined))
      .catch(() => undefined); // Doplnok – skúsi sa pri ďalšom otvorení appky.
  }, []);
  return null;
}
