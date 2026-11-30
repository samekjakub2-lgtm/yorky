'use client';

import { useTranslations } from 'next-intl';
import { type FormEvent, useState, useTransition } from 'react';

import { Button } from '@/components/button';
import { acceptCurrentConsents } from '@/features/legal/actions';
import {
  ConsentFields,
  type ConsentState,
  EMPTY_CONSENTS,
  isConsentComplete,
} from '@/features/legal/consent-fields';
import { deleteMyAccount } from '@/features/profile/actions';

/** Obrazovka /suhlas: chýbajúci alebo zastaraný súhlas, prípadne zmazanie účtu. */
export function ConsentForm() {
  const t = useTranslations('legal');
  const tCommon = useTranslations('common');
  const tProfile = useTranslations('profile');
  const [consents, setConsents] = useState<ConsentState>(EMPTY_CONSENTS);
  const [error, setError] = useState<string>();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pending, startTransition] = useTransition();

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!isConsentComplete(consents)) {
      setError(t('consents.required'));
      return;
    }
    setError(undefined);
    startTransition(async () => {
      // Pri úspechu Server Action presmeruje do aplikácie.
      const result = await acceptCurrentConsents(consents);
      if (!result.ok)
        setError(
          result.error === 'rate_limited'
            ? tCommon('errors.rateLimited')
            : tCommon('errors.generic'),
        );
    });
  };

  const onDelete = () =>
    startTransition(async () => {
      const result = await deleteMyAccount();
      if (!result.ok) setError(tProfile('deleteFailed'));
    });

  return (
    <div className="flex flex-col gap-6">
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <ConsentFields value={consents} onChange={setConsents} error={error} />
        <Button type="submit" loading={pending && !confirmDelete}>
          {t('consentScreen.submit')}
        </Button>
      </form>
      {confirmDelete ? (
        <div
          role="alertdialog"
          aria-labelledby="consent-delete"
          className="bg-surface flex flex-col gap-3 rounded-2xl p-4">
          <p id="consent-delete">{tProfile('deleteAccountConfirm')}</p>
          <Button variant="danger" onClick={onDelete} loading={pending}>
            {tProfile('deleteAccount')}
          </Button>
          <Button variant="secondary" onClick={() => setConfirmDelete(false)}>
            {tProfile('cancel')}
          </Button>
        </div>
      ) : (
        <Button variant="secondary" onClick={() => setConfirmDelete(true)}>
          {t('consentScreen.deleteInstead')}
        </Button>
      )}
    </div>
  );
}
