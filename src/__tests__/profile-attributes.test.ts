import { describe, expect, it } from 'vitest';

import {
  type AttributeOption,
  buildCatalog,
  labelFor,
  visibleKeys,
} from '@/features/profile/attribute-catalog';
import {
  LookingForListSchema,
  parseLookingFor,
  parseOrientation,
  parseRole,
  ProfileAttributesSchema,
} from '@/features/profile/attributes';

const option = (
  attribute: string,
  key: string,
  sort_order: number,
  label_sk = key,
  label_cs = key,
): AttributeOption => ({ attribute, key, label_sk, label_cs, sort_order });

describe('ProfileAttributesSchema', () => {
  it('prijme kľúče aj „neuvádzam“ (null) – či je voľba aktívna, overí DB', () => {
    expect(
      ProfileAttributesSchema.parse({ role: 'married', orientation: null, looking_for: ['chat'] }),
    ).toEqual({ role: 'married', orientation: null, looking_for: ['chat'] });
    expect(
      ProfileAttributesSchema.parse({ role: 'nova_volba_2', orientation: null, looking_for: [] })
        .role,
    ).toBe('nova_volba_2');
  });

  it('odmietne hodnoty mimo formátu kľúča', () => {
    expect(
      ProfileAttributesSchema.safeParse({ role: 'X Y', orientation: null, looking_for: [] })
        .success,
    ).toBe(false);
    expect(
      ProfileAttributesSchema.safeParse({ role: null, orientation: '', looking_for: [] }).success,
    ).toBe(false);
    expect(
      ProfileAttributesSchema.safeParse({
        role: null,
        orientation: null,
        looking_for: ['a'.repeat(33)],
      }).success,
    ).toBe(false);
  });

  it('čo hľadám: odstráni duplicity, najviac 30 položiek', () => {
    expect(LookingForListSchema.parse(['chat', 'relationship', 'chat'])).toEqual([
      'chat',
      'relationship',
    ]);
    expect(
      LookingForListSchema.safeParse(Array.from({ length: 31 }, (_, i) => `k${i}`)).success,
    ).toBe(false);
  });
});

describe('parse* z DB hodnôt', () => {
  it('ponechá iba platné kľúče', () => {
    expect(parseRole('top')).toBe('top');
    expect(parseRole('Nie Kľúč')).toBeNull();
    expect(parseRole(null)).toBeNull();
    expect(parseOrientation('curious')).toBe('curious');
    expect(parseLookingFor(['friends', 'X', 'casual', 'friends'])).toEqual(['friends', 'casual']);
    expect(parseLookingFor(null)).toEqual([]);
  });
});

describe('katalóg volieb', () => {
  const catalog = buildCatalog([
    option('looking_for', 'friends', 2, 'Priateľstvo', 'Přátelství'),
    option('role', 'top', 1, 'Aktív', 'Aktiv'),
    option('looking_for', 'chat', 1, 'Pokec', 'Pokec'),
    option('orientation', 'gay', 1),
  ]);

  it('rozdelí voľby podľa skupiny a zoradí podľa poradia z admin panela', () => {
    expect(catalog.looking_for.map((item) => item.key)).toEqual(['chat', 'friends']);
    expect(catalog.role.map((item) => item.key)).toEqual(['top']);
    expect(catalog.orientation.map((item) => item.key)).toEqual(['gay']);
  });

  it('názov podľa jazyka; neznáma alebo skrytá voľba = null', () => {
    expect(labelFor(catalog, 'role', 'top', 'sk')).toBe('Aktív');
    expect(labelFor(catalog, 'role', 'top', 'cs')).toBe('Aktiv');
    expect(labelFor(catalog, 'role', 'side', 'sk')).toBeNull();
    expect(labelFor(catalog, 'role', null, 'sk')).toBeNull();
  });

  it('zobraziteľné položky „Čo hľadám“ v poradí katalógu', () => {
    expect(visibleKeys(catalog, 'looking_for', ['friends', 'skryta', 'chat'])).toEqual([
      'chat',
      'friends',
    ]);
    expect(visibleKeys(catalog, 'looking_for', null)).toEqual([]);
  });
});
