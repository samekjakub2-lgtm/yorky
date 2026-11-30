'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { type FormEvent, useState } from 'react';

import { Button } from '@/components/button';
import { TextField } from '@/components/text-field';
import {
  authErrorCode,
  EmailSchema,
  usePasswordSignIn,
  useSendOtp,
  useVerifyOtp,
} from '@/features/auth/api';
import { legalRichValues } from '@/features/legal/rich-text';

/**
 * Bežne e-mail + heslo. Kód z e-mailu iba pri registrácii a pri zabudnutom hesle –
 * po jeho overení si používateľ nastaví heslo (/set-password).
 */
type Step = 'password' | 'codeEmail' | 'codeVerify';

export function SignInForm({ startWithRegistration = false }: { startWithRegistration?: boolean }) {
  const t = useTranslations('auth');
  const tConsents = useTranslations('legal.consents');
  const router = useRouter();
  const [step, setStep] = useState<Step>(startWithRegistration ? 'codeEmail' : 'password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string>();
  const passwordSignIn = usePasswordSignIn();
  const sendOtp = useSendOtp();
  const verifyOtp = useVerifyOtp();

  const goTo = (next: Step) => {
    setError(undefined);
    setStep(next);
  };

  const emailIsValid = () => {
    if (EmailSchema.safeParse(email.trim().toLowerCase()).success) return true;
    setError(t('errors.invalidEmail'));
    return false;
  };

  const onPasswordSignIn = (event: FormEvent) => {
    event.preventDefault();
    if (!emailIsValid()) return;
    setError(undefined);
    passwordSignIn.mutate(
      { email, password },
      {
        onSuccess: () => {
          router.replace('/discover');
          router.refresh();
        },
        onError: (err) => {
          const code = authErrorCode(err);
          setError(
            code === 'rate_limited'
              ? t('errors.tooManyAttempts')
              : code === 'invalid_credentials'
                ? t('errors.invalidCredentials')
                : t('errors.signInFailed'),
          );
        },
      },
    );
  };

  const onSendCode = (event: FormEvent) => {
    event.preventDefault();
    if (!emailIsValid()) return;
    setError(undefined);
    sendOtp.mutate(email, {
      onSuccess: () => goTo('codeVerify'),
      onError: (err) =>
        setError(
          authErrorCode(err) === 'rate_limited'
            ? t('errors.tooManyEmails')
            : t('errors.sendFailed'),
        ),
    });
  };

  const onVerify = (event: FormEvent) => {
    event.preventDefault();
    verifyOtp.mutate(
      { email, token: code },
      {
        onSuccess: () => {
          router.replace('/set-password');
          router.refresh();
        },
        onError: () => setError(t('errors.invalidCode')),
      },
    );
  };

  const emailField = (
    <TextField
      label={t('emailLabel')}
      placeholder={t('emailPlaceholder')}
      type="email"
      inputMode="email"
      autoComplete="email"
      autoCapitalize="none"
      value={email}
      onChange={(e) => setEmail(e.target.value)}
    />
  );

  if (step === 'password') {
    return (
      <form onSubmit={onPasswordSignIn} className="flex flex-col gap-4" noValidate>
        {emailField}
        <TextField
          label={t('passwordLabel')}
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={error}
        />
        <Button type="submit" loading={passwordSignIn.isPending}>
          {t('signIn')}
        </Button>
        <Button variant="secondary" onClick={() => goTo('codeEmail')}>
          {t('register')}
        </Button>
        <button
          type="button"
          className="text-muted min-h-11 text-sm underline underline-offset-4"
          onClick={() => goTo('codeEmail')}>
          {t('forgotPassword')}
        </button>
      </form>
    );
  }

  if (step === 'codeEmail') {
    return (
      <form onSubmit={onSendCode} className="flex flex-col gap-4" noValidate>
        <p className="text-sm opacity-80">{t('codeIntro')}</p>
        {emailField}
        <p className="text-muted text-xs">
          {tConsents.rich('registerNotice', legalRichValues({ newTab: true }))}
        </p>
        {error ? (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        ) : null}
        <Button type="submit" loading={sendOtp.isPending}>
          {t('sendCode')}
        </Button>
        <Button variant="secondary" onClick={() => goTo('password')}>
          {t('backToPassword')}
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
      <Button variant="secondary" onClick={() => goTo('codeEmail')}>
        {t('changeEmail')}
      </Button>
    </form>
  );
}
