'use client';

import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import type { ConsentInput } from '@/features/legal/schemas';
import { legalRichValues } from '@/features/legal/rich-text';

export type ConsentState = { age_18: boolean; sensitive_data: boolean };

export const EMPTY_CONSENTS: ConsentState = { age_18: false, sensitive_data: false };

export function isConsentComplete(state: ConsentState): state is ConsentInput {
  return state.age_18 && state.sensitive_data;
}

function ConsentCheckbox({
  id,
  checked,
  onChange,
  children,
}: {
  id: string;
  checked: boolean;
  onChange: (value: boolean) => void;
  children: ReactNode;
}) {
  return (
    <div className="flex items-start gap-3">
      {/* Väčší dotykový cieľ okolo checkboxu (min. 44 px). */}
      <label htmlFor={id} className="-m-2.5 flex size-11 shrink-0 items-center justify-center">
        <input
          id={id}
          type="checkbox"
          required
          className="accent-accent size-6"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
        />
      </label>
      <label htmlFor={id} className="text-sm leading-snug">
        {children}
      </label>
    </div>
  );
}

/**
 * Dva samostatné, vopred nezaškrtnuté súhlasy: (1) vek 18+ a VOP + zásady,
 * (2) výslovný súhlas podľa čl. 9 GDPR. Odkazy sa otvárajú v novej karte.
 */
export function ConsentFields({
  value,
  onChange,
  error,
}: {
  value: ConsentState;
  onChange: (value: ConsentState) => void;
  error?: string;
}) {
  const t = useTranslations('legal.consents');
  const values = legalRichValues({ newTab: true });
  return (
    <fieldset className="flex flex-col gap-4">
      <ConsentCheckbox
        id="consent-age-terms"
        checked={value.age_18}
        onChange={(age_18) => onChange({ ...value, age_18 })}>
        {t.rich('age18Terms', values)}
      </ConsentCheckbox>
      <ConsentCheckbox
        id="consent-sensitive"
        checked={value.sensitive_data}
        onChange={(sensitive_data) => onChange({ ...value, sensitive_data })}>
        {t('sensitiveData')}
        <span className="text-muted mt-1 block text-xs">{t('sensitiveDataHint')}</span>
      </ConsentCheckbox>
      {error ? (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
