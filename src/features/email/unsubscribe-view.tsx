'use client';

import { MailCheck } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useState, useTransition } from 'react';

import { Button, buttonClassName } from '@/components/button';
import { unsubscribeFromEmails } from '@/features/email/actions';
import { tokenFromHash } from '@/features/email/unsubscribe-token';

type State = 'idle' | 'done' | 'missing' | 'failed';

/** Jedno tlačidlo na vypnutie e-mailov. Samotné otvorenie stránky nič nevypne. */
export function UnsubscribeView() {
  const t = useTranslations('emailUnsubscribe');
  const [state, setState] = useState<State>('idle');
  const [pending, startTransition] = useTransition();

  const confirm = () => {
    const token = tokenFromHash(window.location.hash);
    if (!token) return setState('missing');
    startTransition(async () => {
      const result = await unsubscribeFromEmails(token);
      setState(result.ok ? 'done' : result.error === 'invalid_input' ? 'missing' : 'failed');
    });
  };

  if (state === 'done') {
    return (
      <section role="status" className="flex flex-col gap-4">
        <MailCheck aria-hidden className="text-accent size-10" />
        <h1 className="text-3xl leading-tight font-extrabold tracking-tight">{t('doneTitle')}</h1>
        <p className="text-muted">{t('doneBody')}</p>
        <Link href="/discover" className={buttonClassName('secondary')}>
          {t('open')}
        </Link>
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-3xl leading-tight font-extrabold tracking-tight">{t('title')}</h1>
      <p className="text-muted">{t('body')}</p>
      <Button onClick={confirm} loading={pending}>
        {t('confirm')}
      </Button>
      {state === 'missing' || state === 'failed' ? (
        <p role="alert" className="text-sm text-red-600">
          {t(state)}
        </p>
      ) : null}
    </section>
  );
}
