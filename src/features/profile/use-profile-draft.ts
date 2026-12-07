'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, useTransition } from 'react';

import { discoveryKeys } from '@/features/discovery/api';
import { updateMyProfile } from '@/features/profile/actions';
import {
  changedFields,
  type DraftField,
  draftFromProfile,
  type ProfileDraft,
  validateDraft,
} from '@/features/profile/profile-draft';

export type DraftStatus = 'idle' | 'saved' | 'invalid' | 'failed';

/** Ako dlho ostane v lište potvrdenie „Zmeny uložené“. */
const SAVED_MS = 2_500;

/**
 * Jeden koncept pre celú záložku „Upraviť profil“. Základ (baseline) vznikne raz z načítaného
 * profilu; neskoršie načítanie (napr. návrat do okna) rozpísaný koncept neprepíše – základ sa
 * posunie až po úspešnom uložení. Uloží sa iba to, čo sa zmenilo, jedným volaním Server Action.
 */
export function useProfileDraft(profile: Parameters<typeof draftFromProfile>[0]) {
  const queryClient = useQueryClient();
  const [baseline, setBaseline] = useState<ProfileDraft>(() => draftFromProfile(profile));
  const [draft, setDraft] = useState<ProfileDraft>(baseline);
  const [invalid, setInvalid] = useState<ReadonlySet<DraftField>>(new Set());
  const [status, setStatus] = useState<DraftStatus>('idle');
  const [saving, startTransition] = useTransition();

  const changed = changedFields(baseline, draft);
  const isDirty = changed.length > 0;

  // Odchod so zmenami (zatvorenie karty, reload): prehliadač sa opýta. Navigáciu v appke
  // App Router spoľahlivo zastaviť nevie – koncept ostáva aspoň pri prepínaní záložiek.
  useEffect(() => {
    if (!isDirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isDirty]);

  useEffect(() => {
    if (status !== 'saved') return;
    const timer = window.setTimeout(() => setStatus('idle'), SAVED_MS);
    return () => window.clearTimeout(timer);
  }, [status]);

  const set = <K extends DraftField>(field: K, value: ProfileDraft[K]) => {
    setDraft((current) => ({ ...current, [field]: value }));
    setStatus((current) => (current === 'saved' ? current : 'idle'));
    setInvalid((current) => {
      if (!current.has(field)) return current;
      const next = new Set(current);
      next.delete(field);
      return next;
    });
  };

  const save = () => {
    const result = validateDraft(baseline, draft);
    if (!result.ok) {
      setInvalid(new Set(result.invalid));
      setStatus('invalid');
      return;
    }
    setInvalid(new Set());
    const saved = draft;
    startTransition(async () => {
      const response = await updateMyProfile(result.patch);
      if (!response.ok) {
        setStatus(response.error === 'invalid_input' ? 'invalid' : 'failed');
        return;
      }
      setBaseline(saved);
      setStatus('saved');
      await Promise.all([
        // Vlastný profil aj jeho náhľad (get_profile na moje ID).
        queryClient.invalidateQueries({ queryKey: ['profile'] }),
        queryClient.invalidateQueries({ queryKey: discoveryKeys.nearby }),
      ]);
    });
  };

  const discard = () => {
    setDraft(baseline);
    setInvalid(new Set());
    setStatus('idle');
  };

  return { draft, set, isDirty, changed, invalid, status, saving, save, discard };
}

export type ProfileDraftState = ReturnType<typeof useProfileDraft>;
