'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { type FormEvent, useState, useTransition } from 'react';

import { Button } from '@/components/button';
import { TextField } from '@/components/text-field';
import { grantPremium } from '@/features/admin/actions';
import { MAX_PREMIUM_DAYS } from '@/features/admin/schemas';

export function GrantPremiumForm({ userId }: { userId: string }) {
  const t = useTranslations('admin.actions');
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [days, setDays] = useState('30');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string>();
  const [message, setMessage] = useState<string>();
  const [pending, startTransition] = useTransition();

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(undefined);
    startTransition(async () => {
      const result = await grantPremium({ userId, days, reason });
      if (!result.ok) {
        setError(t(`errors.${result.error}`));
        return;
      }
      setMessage(t('done'));
      setOpen(false);
      setReason('');
      router.refresh();
    });
  }

  if (!open) {
    return (
      <div className="flex flex-col gap-1">
        <Button variant="secondary" onClick={() => setOpen(true)}>
          {t('grantPremium')}
        </Button>
        {message ? (
          <p role="status" className="text-muted text-sm">
            {message}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="bg-background flex flex-col gap-2 rounded-2xl p-3">
      <p className="font-semibold">{t('grantPremium')}</p>
      <p className="text-muted text-sm">{t('grantHint')}</p>
      <TextField
        label={t('days')}
        type="number"
        inputMode="numeric"
        min={1}
        max={MAX_PREMIUM_DAYS}
        value={days}
        onChange={(e) => setDays(e.target.value)}
        required
      />
      <TextField
        label={t('reasonLabel')}
        placeholder={t('reasonPlaceholder')}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        minLength={3}
        maxLength={500}
        required
        error={error}
      />
      <div className="grid grid-cols-2 gap-2">
        <Button variant="secondary" onClick={() => setOpen(false)} disabled={pending}>
          {t('cancel')}
        </Button>
        <Button type="submit" loading={pending} disabled={reason.trim().length < 3 || !days}>
          {t('confirm')}
        </Button>
      </div>
    </form>
  );
}
