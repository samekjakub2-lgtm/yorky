'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { type FormEvent, useState } from 'react';

import { Button, buttonClassName } from '@/components/button';
import { TextField } from '@/components/text-field';
import { authErrorCode, useSetPassword } from '@/features/auth/api';
import { PasswordSchema } from '@/features/auth/password';

export function SetPasswordForm({ canSkip }: { canSkip: boolean }) {
  const t = useTranslations('setPassword');
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string>();
  const setPasswordMutation = useSetPassword();

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!PasswordSchema.safeParse(password).success) {
      setError(t('errors.tooShort'));
      return;
    }
    if (password !== confirm) {
      setError(t('errors.mismatch'));
      return;
    }
    setError(undefined);
    setPasswordMutation.mutate(password, {
      onSuccess: () => {
        router.replace('/discover');
        router.refresh();
      },
      onError: (err) => setError(errorMessage(authErrorCode(err))),
    });
  };

  const errorMessage = (code: string | undefined) => {
    switch (code) {
      case 'weak_password':
        return t('errors.weak');
      case 'leaked_password':
        return t('errors.leaked');
      case 'same_password':
        return t('errors.samePassword');
      case 'reauthentication_needed':
      case 'session_not_found':
      case 'session_expired':
        return t('errors.signInAgain');
      default:
        return t('errors.failed');
    }
  };

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      <TextField
        label={t('passwordLabel')}
        type="password"
        autoComplete="new-password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />
      <TextField
        label={t('confirmLabel')}
        type="password"
        autoComplete="new-password"
        value={confirm}
        onChange={(e) => setConfirm(e.target.value)}
        error={error}
      />
      <p className="text-muted text-xs">{t('hint')}</p>
      <Button type="submit" loading={setPasswordMutation.isPending}>
        {t('save')}
      </Button>
      {canSkip && (
        <Link href="/discover" className={buttonClassName('secondary')}>
          {t('keepCurrent')}
        </Link>
      )}
    </form>
  );
}
