'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { type FormEvent, useState } from 'react';

import { Button } from '@/components/button';
import { TextField } from '@/components/text-field';
import { useMfaState, useVerifyMfa } from '@/features/admin/api';

export function MfaView() {
  const t = useTranslations('admin.mfa');
  const router = useRouter();
  const state = useMfaState();
  const verify = useVerifyMfa();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string>();

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!state.data) return;
    setError(undefined);
    verify.mutate(
      { factorId: state.data.factorId, code },
      {
        onSuccess: () => {
          router.replace('/admin');
          router.refresh();
        },
        onError: () => setError(t('invalidCode')),
      },
    );
  }

  return (
    <div className="mx-auto flex max-w-sm flex-col gap-4 py-8">
      <h1 className="text-3xl leading-tight font-extrabold tracking-tight">{t('title')}</h1>
      {state.isError ? <p role="alert">{t('error')}</p> : null}
      {state.data?.kind === 'enroll' ? (
        <>
          <p className="text-muted">{t('enrollIntro')}</p>
          {/* QR kód je data: URL zo Supabase – nič sa nenačítava z cudzieho servera. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={state.data.qrCode}
            alt={t('qrAlt')}
            className="size-48 self-center rounded-2xl bg-white p-2"
          />
          <p className="text-muted text-sm">
            {t('secret')} <code className="break-all">{state.data.secret}</code>
          </p>
        </>
      ) : null}
      {state.data?.kind === 'verify' ? <p className="text-muted">{t('verifyIntro')}</p> : null}
      {state.data ? (
        <form onSubmit={onSubmit} className="flex flex-col gap-3">
          <TextField
            label={t('codeLabel')}
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="\d{6}"
            maxLength={6}
            required
            value={code}
            onChange={(e) => setCode(e.target.value)}
            error={error}
          />
          <Button type="submit" loading={verify.isPending}>
            {t('verify')}
          </Button>
        </form>
      ) : null}
    </div>
  );
}
