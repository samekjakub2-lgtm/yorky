'use client';

import { useTranslations } from 'next-intl';

import { MultiChipGroup, SingleChipGroup } from '@/components/chip';
import { useAttributeLabels } from '@/features/profile/attribute-labels';
import type { DraftField, ProfileDraft } from '@/features/profile/profile-draft';

/**
 * „O mne v skratke“: pozícia, orientácia a čo hľadám ako chipy. Zmena ide do konceptu
 * (uloží ju lišta „Uložiť zmeny“ spolu s ostatnými poľami).
 */
export function AttributesFields({
  draft,
  onChange,
}: {
  draft: ProfileDraft;
  onChange: <K extends DraftField>(field: K, value: ProfileDraft[K]) => void;
}) {
  const t = useTranslations('profile.attributes');
  const labels = useAttributeLabels();

  return (
    <div className="flex flex-col gap-5">
      <SingleChipGroup
        label={t('role')}
        options={labels.roleOptions}
        value={draft.role}
        noneLabel={labels.notSpecified}
        onChange={(role) => onChange('role', role)}
      />
      <SingleChipGroup
        label={t('orientation')}
        options={labels.orientationOptions}
        value={draft.orientation}
        noneLabel={labels.notSpecified}
        onChange={(orientation) => onChange('orientation', orientation)}
      />
      <MultiChipGroup
        label={t('lookingFor')}
        options={labels.lookingForOptions}
        value={draft.looking_for}
        onChange={(looking_for) => onChange('looking_for', looking_for)}
      />
    </div>
  );
}
