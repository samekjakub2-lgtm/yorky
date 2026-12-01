'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useId, useState, useTransition } from 'react';

import { Button } from '@/components/button';
import {
  approveVerification,
  rejectVerification,
  type VerificationDecisionResult,
} from '@/features/admin/actions';
import { REJECTION_CODES, type RejectionCode } from '@/features/verification/schemas';

/** Schváliť / zamietnuť s dôvodom. Po rozhodnutí prejde na ďalšiu čakajúcu žiadosť. */
export function VerificationDecision({ requestId }: { requestId: string }) {
  const t = useTranslations('admin.verifications');
  const tActions = useTranslations('admin.actions');
  const tReasons = useTranslations('verification.rejection');
  const router = useRouter();
  const noteId = useId();
  const [mode, setMode] = useState<'idle' | 'approve' | 'reject'>('idle');
  const [code, setCode] = useState<RejectionCode | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  const finish = (result: VerificationDecisionResult) => {
    if (!result.ok) {
      setError(
        result.error === 'photo_required' ? t('photoRequired') : tActions(`errors.${result.error}`),
      );
      return;
    }
    router.push(
      result.data.nextId ? `/admin/verifications/${result.data.nextId}` : '/admin/verifications',
    );
    router.refresh();
  };

  const approve = () =>
    startTransition(async () => {
      setError(undefined);
      finish(await approveVerification(requestId));
    });

  const reject = () =>
    startTransition(async () => {
      if (!code) return;
      setError(undefined);
      finish(await rejectVerification({ requestId, code, reason: note.trim() || undefined }));
    });

  const noteValid = code !== 'other' || note.trim().length >= 3;

  return (
    <section className="bg-surface flex flex-col gap-3 rounded-2xl p-4">
      <h2 className="text-lg font-bold">{t('decision')}</h2>
      <p className="text-muted text-sm">{t('decisionHint')}</p>

      {mode === 'idle' ? (
        <div className="grid gap-2 sm:grid-cols-2">
          <Button onClick={() => setMode('approve')}>{t('approve')}</Button>
          <Button variant="secondary" onClick={() => setMode('reject')}>
            {t('reject')}
          </Button>
        </div>
      ) : null}

      {mode === 'approve' ? (
        <div className="bg-background flex flex-col gap-2 rounded-2xl p-3">
          <p>{t('approveConfirm')}</p>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" disabled={pending} onClick={() => setMode('idle')}>
              {tActions('cancel')}
            </Button>
            <Button loading={pending} onClick={approve}>
              {t('approve')}
            </Button>
          </div>
        </div>
      ) : null}

      {mode === 'reject' ? (
        <div className="bg-background flex flex-col gap-2 rounded-2xl p-3">
          <fieldset className="flex flex-col gap-1">
            <legend className="mb-1 font-semibold">{t('rejectReason')}</legend>
            {REJECTION_CODES.map((c) => (
              <label key={c} className="flex min-h-11 items-center gap-3">
                <input
                  type="radio"
                  name="rejection-code"
                  value={c}
                  checked={code === c}
                  onChange={() => setCode(c)}
                  className="accent-accent size-5"
                />
                <span>{tReasons(c)}</span>
              </label>
            ))}
          </fieldset>
          <label htmlFor={noteId} className="text-muted text-sm font-medium">
            {code === 'other' ? t('noteRequired') : t('noteOptional')}
          </label>
          <textarea
            id={noteId}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={200}
            rows={2}
            placeholder={t('notePlaceholder')}
            className="bg-surface rounded-2xl px-4 py-3 text-base outline-none focus:ring-2 focus:ring-[var(--accent)]"
          />
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" disabled={pending} onClick={() => setMode('idle')}>
              {tActions('cancel')}
            </Button>
            <Button
              variant="danger"
              loading={pending}
              disabled={!code || !noteValid}
              onClick={reject}>
              {t('reject')}
            </Button>
          </div>
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      ) : null}
    </section>
  );
}
