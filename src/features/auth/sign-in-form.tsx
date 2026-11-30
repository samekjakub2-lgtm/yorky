'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { type FormEvent, useState } from 'react';

import { Button } from '@/components/button';
import { TextField } from '@/components/text-field';
import { EmailSchema, useSendOtp, useVerifyOtp } from '@/features/auth/api';

export function SignInForm() {
  const t = useTranslations('auth');
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const [error, setError] = useState<string>();
  const sendOtp = useSendOtp();
  const verifyOtp = useVerifyOtp();

  const onSendCode = (event: FormEvent) => {
    event.preventDefault();
    if (!EmailSchema.safeParse(email.trim()).success) {
      setError(t('errors.invalidEmail'));
      return;
    }
    setError(undefined);
    sendOtp.mutate(email, {
      onSuccess: () => setCodeSent(true),
      onError: (err) =>
        setError(isRateLimited(err) ? t('errors.tooManyEmails') : t('errors.sendFailed')),
    });
  };

  const onVerify = (event: FormEvent) => {
    event.preventDefault();
    verifyOtp.mutate(
      { email, token: code },
      {
        onSuccess: () => router.replace('/discover'),
        onError: () => setError(t('errors.invalidCode')),
      },
    );
  };

  if (!codeSent) {
    return (
      <form onSubmit={onSendCode} className="flex flex-col gap-4" noValidate>
        <TextField
          label={t('emailLabel')}
          placeholder={t('emailPlaceholder')}
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={error}
        />
        <Button type="submit" loading={sendOtp.isPending}>
          {t('sendCode')}
        </Button>
      </form>
    );
  }

  return (
    <form onSubmit={onVerify} className="flex flex-col gap-4" noValidate>
      <p className="text-sm opacity-80">{t('checkEmail')}</p>
      <TextField
        label={t('codeLabel')}
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={10}
        value={code}
        onChange={(e) => setCode(e.target.value)}
        error={error}
      />
      <Button type="submit" loading={verifyOtp.isPending}>
        {t('verify')}
      </Button>
      <Button variant="secondary" onClick={() => setCodeSent(false)}>
        {t('changeEmail')}
      </Button>
    </form>
  );
}

/** Supabase vracia 429 (`over_email_send_rate_limit`), keď sa pošle priveľa e-mailov. */
function isRateLimited(err: unknown): boolean {
  return typeof err === 'object' && err !== null && 'status' in err && err.status === 429;
}
