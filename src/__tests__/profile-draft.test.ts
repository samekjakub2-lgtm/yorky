import { describe, expect, it } from 'vitest';

import {
  changedFields,
  draftFromProfile,
  type ProfileDraft,
  validateDraft,
} from '@/features/profile/profile-draft';
import { ageOn } from '@/features/profile/schemas';
import { parseProfileTab } from '@/features/profile/tabs';

const row = {
  display_name: 'Jakub',
  bio: 'Ahoj',
  height_cm: 180,
  weight_kg: null,
  penis_length_cm: null,
  role: 'top',
  orientation: 'gay',
  looking_for: ['chat', 'relationship'],
};

const base = draftFromProfile(row);
const edit = (patch: Partial<ProfileDraft>): ProfileDraft => ({ ...base, ...patch });

describe('koncept profilu', () => {
  it('z profilu urobí koncept (čísla ako text, looking_for bez zmeny)', () => {
    expect(base.height_cm).toBe('180');
    expect(base.weight_kg).toBe('');
    expect(base.looking_for).toEqual(['chat', 'relationship']);
  });

  it('iné poradie „Čo hľadám“ nie je zmena', () => {
    expect(changedFields(base, edit({ looking_for: ['relationship', 'chat'] }))).toEqual([]);
  });

  it('bez zmeny nie je nič neuložené; ručne vrátená zmena tiež nie', () => {
    expect(changedFields(base, base)).toEqual([]);
    expect(changedFields(base, edit({ bio: 'Ahoj  ' }))).toEqual([]);
    expect(changedFields(base, edit({ height_cm: '0180' }))).toEqual([]);
    expect(changedFields(base, edit({ looking_for: ['chat', 'relationship'] }))).toEqual([]);
  });

  it('zachytí zmenu textu, čísla aj chipov', () => {
    expect(
      changedFields(base, edit({ bio: 'Nové', weight_kg: '75', role: 'bottom', looking_for: [] })),
    ).toEqual(['bio', 'weight_kg', 'role', 'looking_for']);
  });

  it('uloží iba zmenené polia, prevedené ako pre server', () => {
    const result = validateDraft(base, edit({ weight_kg: '75', bio: '  ', orientation: null }));
    expect(result).toEqual({ ok: true, patch: { bio: null, weight_kg: 75, orientation: null } });
  });

  it('vymazané číslo = null', () => {
    expect(validateDraft(base, edit({ height_cm: '' }))).toEqual({
      ok: true,
      patch: { height_cm: null },
    });
  });

  it('neplatné zmenené pole zablokuje uloženie a označí sa', () => {
    expect(validateDraft(base, edit({ height_cm: '300', display_name: ' ' }))).toEqual({
      ok: false,
      invalid: ['display_name', 'height_cm'],
    });
    expect(validateDraft(base, edit({ weight_kg: '75.5' }))).toEqual({
      ok: false,
      invalid: ['weight_kg'],
    });
  });

  it('staré neplatné nezmenené pole neblokuje uloženie iných zmien', () => {
    const legacy = draftFromProfile({ ...row, height_cm: 90 });
    expect(validateDraft(legacy, { ...legacy, bio: 'Nové bio' })).toEqual({
      ok: true,
      patch: { bio: 'Nové bio' },
    });
  });
});

describe('profil – pomocné funkcie', () => {
  it('vek podľa dátumu narodenia', () => {
    const today = new Date('2026-12-07T12:00:00Z');
    expect(ageOn('2000-12-07', today)).toBe(26);
    expect(ageOn('2000-12-08', today)).toBe(25);
    expect(ageOn('1990-01-15', today)).toBe(36);
  });

  it('záložka z adresy', () => {
    expect(parseProfileTab('nastavenia')).toBe('nastavenia');
    expect(parseProfileTab(undefined)).toBe('upravit');
    expect(parseProfileTab(['nastavenia', 'x'])).toBe('nastavenia');
    expect(parseProfileTab('hack')).toBe('upravit');
  });
});
