'use client';

import { useTranslations } from 'next-intl';
import { useState, useTransition } from 'react';

import { Button } from '@/components/button';
import { MultiChipGroup, SingleChipGroup } from '@/components/chip';
import { SkipButton } from '@/features/onboarding/skip-button';
import { updateMyProfile } from '@/features/profile/actions';
import { useAttributeLabels } from '@/features/profile/attribute-labels';
import type { LookingFor, Role } from '@/features/profile/attributes';

/** Krok 2: čo hľadám a pozícia – voľby z katalógu, ktorý spravuje admin. */
export function ChoicesStep({
  initialRole,
  onNext,
}: {
  initialRole: Role | null;
  onNext: () => void;
}) {
  const t = useTranslations('onboarding.steps');
  const tAttributes = useTranslations('profile.attributes');
  const labels = useAttributeLabels();
  const [lookingFor, setLookingFor] = useState<LookingFor[]>([]);
  const [role, setRole] = useState<Role | null>(initialRole);
  const [failed, setFailed] = useState(false);
  const [saving, startSaving] = useTransition();

  const save = () => {
    setFailed(false);
    startSaving(async () => {
      const result = await updateMyProfile({ role, looking_for: lookingFor });
      if (result.ok) onNext();
      else setFailed(true);
    });
  };

  return (
    <>
      <MultiChipGroup
        label={tAttributes('lookingFor')}
        options={labels.lookingForOptions}
        value={lookingFor}
        disabled={saving}
        onChange={setLookingFor}
      />
      <SingleChipGroup
        label={tAttributes('role')}
        options={labels.roleOptions}
        value={role}
        noneLabel={labels.notSpecified}
        disabled={saving}
        onChange={setRole}
      />
      {failed ? (
        <p role="alert" className="text-sm text-red-600">
          {t('choices.failed')}
        </p>
      ) : null}
      <div className="flex flex-col gap-1">
        <Button
          onClick={save}
          loading={saving}
          disabled={lookingFor.length === 0 && role === initialRole}>
          {t('saveContinue')}
        </Button>
        <SkipButton onClick={onNext} disabled={saving} />
      </div>
    </>
  );
}
