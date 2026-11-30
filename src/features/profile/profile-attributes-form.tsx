'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState, useTransition } from 'react';

import { MultiChipGroup, SingleChipGroup } from '@/components/chip';
import { updateMyProfile } from '@/features/profile/actions';
import { profileKeys } from '@/features/profile/api';
import { useAttributeLabels } from '@/features/profile/attribute-labels';
import type { LookingFor, Orientation, Role } from '@/features/profile/attributes';

type Attributes = { role: Role | null; orientation: Orientation | null; looking_for: LookingFor[] };

/**
 * „O mne v skratke“: rola, orientácia a čo hľadám ako chipy.
 * Ukladá sa hneď po ťuknutí; pri chybe sa výber vráti späť.
 */
export function ProfileAttributesForm({ initial }: { initial: Attributes }) {
  const t = useTranslations('profile.attributes');
  const tCommon = useTranslations('common');
  const labels = useAttributeLabels();
  const queryClient = useQueryClient();
  const [value, setValue] = useState<Attributes>(initial);
  const [failed, setFailed] = useState(false);
  const [, startTransition] = useTransition();

  const save = (patch: Partial<Attributes>) => {
    const previous = value;
    setValue({ ...value, ...patch });
    setFailed(false);
    startTransition(async () => {
      const result = await updateMyProfile(patch);
      if (!result.ok) {
        setValue(previous);
        setFailed(true);
        return;
      }
      await queryClient.invalidateQueries({ queryKey: profileKeys.mine });
    });
  };

  return (
    <div className="flex flex-col gap-5">
      <SingleChipGroup
        label={t('role')}
        options={labels.roleOptions}
        value={value.role}
        noneLabel={labels.notSpecified}
        onChange={(role) => save({ role })}
      />
      <SingleChipGroup
        label={t('orientation')}
        options={labels.orientationOptions}
        value={value.orientation}
        noneLabel={labels.notSpecified}
        onChange={(orientation) => save({ orientation })}
      />
      <MultiChipGroup
        label={t('lookingFor')}
        options={labels.lookingForOptions}
        value={value.looking_for}
        onChange={(looking_for) => save({ looking_for })}
      />
      <p role="status" className="min-h-5 text-sm">
        {failed ? <span className="text-red-600">{tCommon('errors.generic')}</span> : null}
      </p>
    </div>
  );
}
