'use client';

import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { BottomSheet } from '@/components/bottom-sheet';
import { Button } from '@/components/button';
import { MultiChipGroup } from '@/components/chip';
import {
  type DiscoveryFilters,
  EMPTY_FILTERS,
  FILTER_AGE_MAX,
  FILTER_AGE_MIN,
} from '@/features/discovery/filters';
import { useAttributeLabels } from '@/features/profile/attribute-labels';

const AGES = Array.from(
  { length: FILTER_AGE_MAX - FILTER_AGE_MIN + 1 },
  (_, i) => FILTER_AGE_MIN + i,
);

type FiltersSheetProps = {
  open: boolean;
  value: DiscoveryFilters;
  onClose: () => void;
  onApply: (filters: DiscoveryFilters) => void;
};

/** Filtre v Okolí. Upravuje sa koncept, do zoznamu sa prenesie až tlačidlom „Použiť“. */
export function FiltersSheet({ open, value, onClose, onApply }: FiltersSheetProps) {
  const t = useTranslations('discovery.filters');
  const tCommon = useTranslations('common');
  const labels = useAttributeLabels();
  const [draft, setDraft] = useState(value);
  const [wasOpen, setWasOpen] = useState(open);
  const minId = useId();
  const maxId = useId();

  // Pri každom otvorení začni z aktuálnych filtrov.
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setDraft(value);
  }

  const patch = (next: Partial<DiscoveryFilters>) => setDraft((d) => ({ ...d, ...next }));

  const ageSelect = (id: string, label: string, isMin: boolean) => {
    const age = isMin ? draft.ageMin : draft.ageMax;
    return (
      <div className="flex flex-1 flex-col gap-1">
        <label htmlFor={id} className="text-muted text-xs">
          {label}
        </label>
        <select
          id={id}
          value={age ?? ''}
          onChange={(e) => {
            const next = e.target.value === '' ? null : Number(e.target.value);
            const other = isMin ? draft.ageMax : draft.ageMin;
            // Rozsah drž platný: ak by od > do, posuň druhú hranicu.
            if (next !== null && other !== null && (isMin ? next > other : next < other)) {
              patch({ ageMin: next, ageMax: next });
              return;
            }
            patch(isMin ? { ageMin: next } : { ageMax: next });
          }}
          className="bg-surface min-h-12 rounded-2xl px-4 text-base outline-none focus:ring-2 focus:ring-[var(--accent)]">
          <option value="">{t('ageAny')}</option>
          {AGES.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>
      </div>
    );
  };

  const toggle = (label: string, checked: boolean, onChange: (value: boolean) => void) => (
    <label className="flex min-h-12 items-center justify-between gap-4">
      <span>{label}</span>
      <input
        type="checkbox"
        role="switch"
        className="accent-accent size-6"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
    </label>
  );

  return (
    <BottomSheet
      open={open}
      title={t('title')}
      closeLabel={tCommon('close')}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={() => setDraft(EMPTY_FILTERS)}>
            {t('reset')}
          </Button>
          <Button onClick={() => onApply(draft)}>{t('apply')}</Button>
        </>
      }>
      <div className="flex flex-col gap-6">
        <fieldset className="flex flex-col gap-2">
          <legend className="text-muted mb-2 text-sm">{t('age')}</legend>
          <div className="flex gap-3">
            {ageSelect(minId, t('ageFrom'), true)}
            {ageSelect(maxId, t('ageTo'), false)}
          </div>
        </fieldset>
        <MultiChipGroup
          label={t('role')}
          options={labels.roleOptions}
          value={draft.roles}
          onChange={(roles) => patch({ roles })}
        />
        <MultiChipGroup
          label={t('lookingFor')}
          options={labels.lookingForOptions}
          value={draft.lookingFor}
          onChange={(lookingFor) => patch({ lookingFor })}
        />
        <div className="flex flex-col divide-y divide-black/5 dark:divide-white/10">
          {toggle(t('withPhoto'), draft.withPhoto, (withPhoto) => patch({ withPhoto }))}
          {toggle(t('onlineOnly'), draft.onlineOnly, (onlineOnly) => patch({ onlineOnly }))}
        </div>
      </div>
    </BottomSheet>
  );
}
