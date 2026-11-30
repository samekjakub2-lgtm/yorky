'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

import { Button } from '@/components/button';
import { deletePushSubscription, savePushSubscription } from '@/features/push/actions';
import { VAPID_PUBLIC_KEY } from '@/features/push/vapid';
import {
  getPushSubscription,
  isPushSupported,
  needsInstallForPush,
  subscribeToPush,
  unsubscribeFromPush,
} from '@/lib/platform/push';

type State = 'loading' | 'unsupported' | 'needs-install' | 'denied' | 'off' | 'on' | 'busy';

/** Zapnutie / vypnutie upozornení (nová správa, like, match) na tomto zariadení. */
export function PushToggle() {
  const t = useTranslations('push');
  const [state, setState] = useState<State>('loading');
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const detect = async (): Promise<State> => {
      if (needsInstallForPush()) return 'needs-install';
      if (!isPushSupported()) return 'unsupported';
      if (Notification.permission === 'denied') return 'denied';
      const subscription = await getPushSubscription();
      if (!subscription) return 'off';
      // Odber v prehliadači existuje – zosynchronizujeme ho so serverom
      // (napr. po prihlásení iného účtu na tom istom zariadení).
      await savePushSubscription(subscription);
      return 'on';
    };
    detect()
      .then((next) => {
        if (!cancelled) setState(next);
      })
      .catch(() => {
        if (!cancelled) setState('off');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const enable = async () => {
    setState('busy');
    setError(false);
    try {
      const subscription = await subscribeToPush(VAPID_PUBLIC_KEY);
      const result = await savePushSubscription(subscription);
      if (!result.ok) setError(true);
      setState(result.ok ? 'on' : 'off');
    } catch {
      if (Notification.permission === 'denied') {
        setState('denied');
      } else {
        setError(true);
        setState('off');
      }
    }
  };

  const disable = async () => {
    setState('busy');
    setError(false);
    try {
      const endpoint = await unsubscribeFromPush();
      if (endpoint) await deletePushSubscription(endpoint);
      setState('off');
    } catch {
      setError(true);
      setState('on');
    }
  };

  if (state === 'loading' || state === 'unsupported') return null;
  if (state === 'needs-install') return <p className="text-muted py-3 text-sm">{t('iosHint')}</p>;
  if (state === 'denied') return <p className="text-muted py-3 text-sm">{t('denied')}</p>;

  return (
    <div className="flex flex-col gap-2 py-3">
      <p className="text-muted text-sm">{state === 'on' ? t('enabled') : t('hint')}</p>
      {state === 'on' ? (
        <Button variant="secondary" onClick={() => void disable()}>
          {t('disable')}
        </Button>
      ) : (
        <Button variant="secondary" disabled={state === 'busy'} onClick={() => void enable()}>
          {t('enable')}
        </Button>
      )}
      {error ? <p className="text-sm text-red-600">{t('error')}</p> : null}
    </div>
  );
}
