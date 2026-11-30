'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { type FormEvent, useId, useState, useTransition } from 'react';

import { Button } from '@/components/button';
import { NumberField } from '@/components/number-field';
import { TextField } from '@/components/text-field';
import { updateMyProfile } from '@/features/profile/actions';
import { profileKeys } from '@/features/profile/api';
import {
  HEIGHT_RANGE,
  PENIS_LENGTH_RANGE,
  ProfileDetailsSchema,
  WEIGHT_RANGE,
} from '@/features/profile/schemas';

const BIO_MAX = 500;

type Initial = {
  display_name: string;
  bio: string | null;
  height_cm: number | null;
  weight_kg: number | null;
  penis_length_cm: number | null;
};
type Status = 'idle' | 'saved' | 'invalid' | 'failed';
type FieldKey = 'display_name' | 'height_cm' | 'weight_kg' | 'penis_length_cm';

/** Prázdne pole = null (údaj vymazaný); inak číslo (Zod overí celé číslo a rozsah). */
const toNumberOrNull = (value: string) => (value.trim() === '' ? null : Number(value));
const toText = (value: number | null) => value?.toString() ?? '';

export function ProfileDetailsForm({ initial }: { initial: Initial }) {
  const t = useTranslations('profile.details');
  const tCommon = useTranslations('common');
  const queryClient = useQueryClient();
  const bioId = useId();
  const [name, setName] = useState(initial.display_name);
  const [bio, setBio] = useState(initial.bio ?? '');
  const [height, setHeight] = useState(toText(initial.height_cm));
  const [weight, setWeight] = useState(toText(initial.weight_kg));
  const [penisLength, setPenisLength] = useState(toText(initial.penis_length_cm));
  const [status, setStatus] = useState<Status>('idle');
  const [invalidFields, setInvalidFields] = useState<ReadonlySet<FieldKey>>(new Set());
  const [pending, startTransition] = useTransition();

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = ProfileDetailsSchema.safeParse({
      display_name: name,
      bio,
      height_cm: toNumberOrNull(height),
      weight_kg: toNumberOrNull(weight),
      penis_length_cm: toNumberOrNull(penisLength),
    });
    if (!parsed.success) {
      setInvalidFields(new Set(parsed.error.issues.map((issue) => issue.path[0] as FieldKey)));
      setStatus('invalid');
      return;
    }
    setInvalidFields(new Set());
    startTransition(async () => {
      const result = await updateMyProfile(parsed.data);
      setStatus(result.ok ? 'saved' : result.error === 'invalid_input' ? 'invalid' : 'failed');
      if (result.ok) await queryClient.invalidateQueries({ queryKey: profileKeys.mine });
    });
  };

  const change =
    <T,>(setter: (value: T) => void) =>
    (value: T) => {
      setter(value);
      setStatus('idle');
      setInvalidFields(new Set());
    };

  const errorFor = (field: FieldKey, message: string) =>
    invalidFields.has(field) ? message : undefined;
  const nameError = errorFor('display_name', t('errors.name'));
  const heightError = errorFor('height_cm', t('errors.height', HEIGHT_RANGE));
  const weightError = errorFor('weight_kg', t('errors.weight', WEIGHT_RANGE));
  const penisLengthError = errorFor('penis_length_cm', t('errors.penisLength', PENIS_LENGTH_RANGE));

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      <TextField
        label={t('nameLabel')}
        autoComplete="nickname"
        maxLength={30}
        value={name}
        onChange={(e) => change(setName)(e.target.value)}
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
          value={bio}
          onChange={(e) => change(setBio)(e.target.value)}
          className="bg-surface placeholder:text-muted rounded-2xl px-4 py-3 text-base outline-none focus:ring-2 focus:ring-[var(--accent)]"
        />
        <p className="text-muted self-end text-xs">
          {t('bioCounter', { count: bio.length, max: BIO_MAX })}
        </p>
      </div>
      <NumberField
        label={t('heightLabel')}
        unit={t('unitCm')}
        clearLabel={t('clear', { field: t('heightLabel') })}
        min={HEIGHT_RANGE.min}
        max={HEIGHT_RANGE.max}
        placeholder={t('heightPlaceholder')}
        value={height}
        onChange={change(setHeight)}
        error={heightError}
      />
      <NumberField
        label={t('weightLabel')}
        unit={t('unitKg')}
        clearLabel={t('clear', { field: t('weightLabel') })}
        min={WEIGHT_RANGE.min}
        max={WEIGHT_RANGE.max}
        placeholder={t('weightPlaceholder')}
        value={weight}
        onChange={change(setWeight)}
        error={weightError}
      />
      <NumberField
        label={t('penisLengthLabel')}
        unit={t('unitCm')}
        clearLabel={t('clear', { field: t('penisLengthLabel') })}
        min={PENIS_LENGTH_RANGE.min}
        max={PENIS_LENGTH_RANGE.max}
        placeholder={t('penisLengthPlaceholder')}
        value={penisLength}
        onChange={change(setPenisLength)}
        error={penisLengthError}
      />
      <Button type="submit" loading={pending}>
        {tCommon('save')}
      </Button>
      <p role="status" className="min-h-5 text-sm">
        {status === 'saved' ? <span className="text-muted">{t('saved')}</span> : null}
        {status === 'invalid' ? <span className="text-red-600">{t('invalid')}</span> : null}
        {status === 'failed' ? (
          <span className="text-red-600">{tCommon('errors.generic')}</span>
        ) : null}
      </p>
    </form>
  );
}
