import { describe, expect, it } from 'vitest';

import {
  countRecentTaps,
  hasStatus,
  MAX_NEWCOMERS,
  pickNewcomers,
  pickStories,
  tileTags,
} from '@/features/discovery/nearby-highlights';

const person = (
  id: string,
  extra: Partial<{
    status_preset: string | null;
    status_text: string | null;
    is_new: boolean;
  }> = {},
) => ({
  id,
  status_preset: null,
  status_text: null,
  is_new: false,
  ...extra,
});

describe('pás Práve teraz', () => {
  it('berie iba ľudí s aktívnym statusom v poradí mriežky', () => {
    const people = [
      person('a'),
      person('b', { status_preset: 'coffee' }),
      person('c', { status_text: '  ' }),
      person('d', { status_text: 'Na prechádzke' }),
    ];
    expect(pickStories(people).map((p) => p.id)).toEqual(['b', 'd']);
    expect(hasStatus(people[2])).toBe(false);
  });

  it('má strop', () => {
    const people = Array.from({ length: 30 }, (_, i) => person(String(i), { status_text: 'x' }));
    expect(pickStories(people, 5)).toHaveLength(5);
  });
});

describe('Noví v okolí', () => {
  it('iba profily s is_new, najviac 4, poradie podľa mriežky (pásma)', () => {
    const people = ['a', 'b', 'c', 'd', 'e', 'f'].map((id, i) => person(id, { is_new: i !== 1 }));
    expect(pickNewcomers(people).map((p) => p.id)).toEqual(['a', 'c', 'd', 'e']);
    expect(MAX_NEWCOMERS).toBe(4);
  });
});

describe('štítky na dlaždici', () => {
  it('pozícia a čo hľadám, najviac 2', () => {
    expect(tileTags('Top', ['Vzťah', 'Chat', 'Priatelia'], 2)).toEqual(['Top', 'Vzťah']);
    expect(tileTags(null, ['Vzťah', 'Chat', 'Priatelia'], 2)).toEqual(['Vzťah', 'Chat']);
    expect(tileTags(null, [], 2)).toEqual([]);
  });
});

describe('Tvoja aktivita', () => {
  it('počíta žmurknutia za posledných 7 dní', () => {
    const now = Date.parse('2026-12-07T12:00:00Z');
    const taps = [
      { created_at: '2026-12-07T10:00:00Z' },
      { created_at: '2026-12-01T12:00:00Z' },
      { created_at: '2026-11-29T12:00:00Z' },
    ];
    expect(countRecentTaps(taps, now)).toBe(2);
  });
});
