'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

import { Switch } from '@/components/switch';
import { deletePushSubscription, savePushSubscription } from '@/features/push/actions';
import { enablePush } from '@/features/push/enable-push';
import { IosInstallGuide } from '@/features/push/ios-install-guide';
import {
  getPushSubscription,
  isPushSupported,
  needsInstallForPush,
  unsubscribeFromPush,
} from '@/lib/platform/push';

type State = 'loading' | 'unsupported' | 'needs-install' | 'denied' | 'off' | 'on' | 'busy';

/** Zapnutie / vypnutie upozornení (nová správa, like, match) na tomto zariadení. */
export function PushToggle() {
  const t = useTranslations('push');
  const [state, setState] = useState<State>('loading');
  const [error, setError] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);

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
    const result = await enablePush();
    setError(result === 'failed');
    setState(result === 'failed' ? 'off' : result);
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
  if (state === 'needs-install') {
    return (
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2">
        <span className="flex min-w-0 flex-1 basis-48 flex-col gap-0.5">
          <span className="font-medium">{t('switchLabel')}</span>
          <span className="text-muted text-xs">{t('iosHint')}</span>
        </span>
        <button
          type="button"
          onClick={() => setGuideOpen(true)}
          className="text-accent min-h-11 text-sm font-semibold">
          {t('guide.open')}
        </button>
        <IosInstallGuide open={guideOpen} onClose={() => setGuideOpen(false)} />
      </div>
    );
  }
  if (state === 'denied') return <p className="text-muted py-3 text-sm">{t('denied')}</p>;

  return (
    <div className="flex flex-col">
      <Switch
        label={t('switchLabel')}
        description={state === 'on' ? t('enabled') : t('hint')}
        checked={state === 'on'}
        disabled={state === 'busy'}
        onChange={(on) => void (on ? enable() : disable())}
      />
      {error ? (
        <p role="alert" className="text-sm text-red-600">
          {t('error')}
        </p>
      ) : null}
    </div>
  );
}
