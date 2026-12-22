import { describe, expect, it } from 'vitest';

import { firstUnfinishedStep, stepAfter } from '@/features/onboarding/steps';
import { profileCompletion } from '@/features/profile/profile-completion';

const NOTHING = { photo: false, looking_for: false, location: false, bio: false, prompt: false };
const EVERYTHING = { photo: true, looking_for: true, location: true, bio: true, prompt: true };

describe('dokončenie profilu', () => {
  it('nový profil má 20 % a ako prvý krok fotku', () => {
    expect(profileCompletion(NOTHING)).toEqual({ percent: 20, next: 'photo' });
  });

  it('úplný profil má presne 100 % a žiadny ďalší krok', () => {
    expect(profileCompletion(EVERYTHING)).toEqual({ percent: 100, next: null });
  });

  it('ponúkne vždy iba prvý chýbajúci krok', () => {
    expect(profileCompletion({ ...NOTHING, photo: true, looking_for: true })).toEqual({
      percent: 60,
      next: 'location',
    });
    expect(profileCompletion({ ...EVERYTHING, prompt: false })).toEqual({
      percent: 90,
      next: 'prompt',
    });
  });
});

describe('sprievodca po registrácii', () => {
  it('pokračuje prvým nedokončeným krokom', () => {
    expect(firstUnfinishedStep({ photo: false, choices: false, location: false })).toBe('photo');
    expect(firstUnfinishedStep({ photo: true, choices: true, location: false })).toBe('location');
    expect(firstUnfinishedStep({ photo: true, choices: true, location: true })).toBeNull();
  });

  it('kroky idú za sebou a po poslednom sa končí', () => {
    expect(stepAfter('photo')).toBe('choices');
    expect(stepAfter('choices')).toBe('location');
    expect(stepAfter('location')).toBeNull();
  });
});
