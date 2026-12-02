import { describe, expect, it } from 'vitest';

import {
  LookingForListSchema,
  parseLookingFor,
  parseOrientation,
  parseRole,
  ProfileAttributesSchema,
} from '@/features/profile/attributes';

describe('ProfileAttributesSchema', () => {
  it('prijme platné hodnoty aj „neuvádzam“ (null)', () => {
    expect(
      ProfileAttributesSchema.parse({ role: 'married', orientation: null, looking_for: ['chat'] }),
    ).toEqual({ role: 'married', orientation: null, looking_for: ['chat'] });
  });

  it('odmietne neznámu rolu, orientáciu aj hodnotu v čo hľadám', () => {
    expect(
      ProfileAttributesSchema.safeParse({ role: 'xyz', orientation: null, looking_for: [] })
        .success,
    ).toBe(false);
    expect(
      ProfileAttributesSchema.safeParse({ role: null, orientation: 'straight', looking_for: [] })
        .success,
    ).toBe(false);
    expect(
      ProfileAttributesSchema.safeParse({ role: null, orientation: null, looking_for: ['money'] })
        .success,
    ).toBe(false);
  });

  it('čo hľadám: odstráni duplicity a zoradí kanonicky', () => {
    expect(LookingForListSchema.parse(['chat', 'relationship', 'chat'])).toEqual([
      'relationship',
      'chat',
    ]);
  });
});

describe('parse* z DB hodnôt', () => {
  it('neznáme hodnoty ignoruje', () => {
    expect(parseRole('top')).toBe('top');
    expect(parseRole('nieco')).toBeNull();
    expect(parseRole(null)).toBeNull();
    expect(parseOrientation('curious')).toBe('curious');
    expect(parseLookingFor(['friends', 'x', 'casual'])).toEqual(['casual', 'friends']);
    expect(parseLookingFor(null)).toEqual([]);
  });

  it('odstránené hodnoty (Side, Hneď teraz) už nepozná', () => {
    expect(parseRole('side')).toBeNull();
    expect(parseLookingFor(['right_now', 'gloryhole', 'fling'])).toEqual(['fling', 'gloryhole']);
  });
});
