'use client';

import { useTranslations } from 'next-intl';
import { useId } from 'react';

import { NumberField } from '@/components/number-field';
import { TextField } from '@/components/text-field';
import type { DraftField, ProfileDraft } from '@/features/profile/profile-draft';
import { HEIGHT_RANGE, PENIS_LENGTH_RANGE, WEIGHT_RANGE } from '@/features/profile/schemas';

export const BIO_MAX = 500;

type FieldsProps = {
  draft: ProfileDraft;
  invalid: ReadonlySet<DraftField>;
  onChange: <K extends DraftField>(field: K, value: ProfileDraft[K]) => void;
};

/** „O mne“: meno a bio (súčasť konceptu, ukladá sa lištou „Uložiť zmeny“). */
export function AboutFields({ draft, invalid, onChange }: FieldsProps) {
  const t = useTranslations('profile.details');
  const bioId = useId();
  const nameError = invalid.has('display_name') ? t('errors.name') : undefined;
  return (
    <div className="flex flex-col gap-4">
      <TextField
        label={t('nameLabel')}
        autoComplete="nickname"
        maxLength={30}
        value={draft.display_name}
        onChange={(e) => onChange('display_name', e.target.value)}
        error={nameError}
      />
      <div className="flex flex-col gap-1">
        <label htmlFor={bioId} className="text-muted text-sm">
          {t('bioLabel')}
        </label>
        <textarea
          id={bioId}
          rows={4}
          maxLength={BIO_MAX}
          placeholder={t('bioPlaceholder')}
          value={draft.bio}
          onChange={(e) => onChange('bio', e.target.value)}
          aria-invalid={invalid.has('bio')}
          className="bg-surface placeholder:text-muted rounded-2xl px-4 py-3 text-base outline-none focus:ring-2 focus:ring-[var(--accent)]"
        />
        <p className="text-muted self-end text-xs">
          {t('bioCounter', { count: draft.bio.length, max: BIO_MAX })}
        </p>
      </div>
    </div>
  );
}

/** Výška, hmotnosť a dĺžka v jednom riadku troch polí (na mobile nezaberajú tri riadky). */
export function BodyFields({ draft, invalid, onChange }: FieldsProps) {
  const t = useTranslations('profile.details');
  const errorId = useId();
  const heightError = invalid.has('height_cm') ? t('errors.height', HEIGHT_RANGE) : undefined;
  const weightError = invalid.has('weight_kg') ? t('errors.weight', WEIGHT_RANGE) : undefined;
  const lengthError = invalid.has('penis_length_cm')
    ? t('errors.penisLength', PENIS_LENGTH_RANGE)
    : undefined;
  const errors = [heightError, weightError, lengthError].filter(
    (message): message is string => message !== undefined,
  );

  return (
    <div className="flex flex-col gap-1">
      <div className="grid grid-cols-3 gap-2">
        <NumberField
          compact
          describedBy={errors.length > 0 ? errorId : undefined}
          label={t('heightShort')}
          unit={t('unitCm')}
          clearLabel={t('clear', { field: t('heightLabel') })}
          min={HEIGHT_RANGE.min}
          max={HEIGHT_RANGE.max}
          placeholder={t('heightPlaceholder')}
          value={draft.height_cm}
          onChange={(value) => onChange('height_cm', value)}
          error={heightError}
        />
        <NumberField
          compact
          describedBy={errors.length > 0 ? errorId : undefined}
          label={t('weightShort')}
          unit={t('unitKg')}
          clearLabel={t('clear', { field: t('weightLabel') })}
          min={WEIGHT_RANGE.min}
          max={WEIGHT_RANGE.max}
          placeholder={t('weightPlaceholder')}
          value={draft.weight_kg}
          onChange={(value) => onChange('weight_kg', value)}
          error={weightError}
        />
        <NumberField
          compact
          describedBy={errors.length > 0 ? errorId : undefined}
          label={t('penisLengthShort')}
          unit={t('unitCm')}
          clearLabel={t('clear', { field: t('penisLengthLabel') })}
          min={PENIS_LENGTH_RANGE.min}
          max={PENIS_LENGTH_RANGE.max}
          placeholder={t('penisLengthPlaceholder')}
          value={draft.penis_length_cm}
          onChange={(value) => onChange('penis_length_cm', value)}
          error={lengthError}
        />
      </div>
      {errors.length > 0 ? (
        <div id={errorId} role="alert" className="flex flex-col text-sm text-red-600">
          {errors.map((message) => (
            <p key={message}>{message}</p>
          ))}
        </div>
      ) : null}
    </div>
  );
}
