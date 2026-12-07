import { describe, expect, it } from 'vitest';

import {
  firstUnseenIndex,
  groupStories,
  nextPosition,
  previousPosition,
  type StoryRow,
} from '@/features/stories/group';
import { CreateStorySchema, normalizeCaption, storyErrorFromDb } from '@/features/stories/schemas';

const U = '00000000-0000-0000-0000-00000000000a';
const S = '10000000-0000-0000-0000-0000000000b1';

const row = (user: string, story: string, seen: boolean, mine = false): StoryRow => ({
  story_id: story,
  user_id: user,
  display_name: user.toUpperCase(),
  age: 30,
  avatar_path: null,
  is_verified: false,
  distance_bucket_km: mine ? null : 1,
  photo_path: `${user}/${story}.jpg`,
  caption: null,
  seen,
  is_mine: mine,
});

describe('groupStories', () => {
  const rows = [
    row('me', 'm1', true, true),
    row('b', 'b1', true),
    row('b', 'b2', false),
    row('c', 'c1', true),
  ];
  const authors = groupStories(rows);

  it('zoskupí podľa autora v poradí zo servera', () => {
    expect(authors.map((a) => a.userId)).toEqual(['me', 'b', 'c']);
    expect(authors[1].stories.map((s) => s.id)).toEqual(['b1', 'b2']);
  });

  it('allSeen iba ak sú pozreté všetky príbehy autora', () => {
    expect(authors.map((a) => a.allSeen)).toEqual([true, false, true]);
    expect(authors[0].isMine).toBe(true);
  });

  it('prehrávač začne na prvom nepozretom príbehu', () => {
    expect(firstUnseenIndex(authors[1])).toBe(1);
    expect(firstUnseenIndex(authors[2])).toBe(0);
  });

  it('ďalší/predchádzajúci prechádza medzi autormi a na konci vráti null', () => {
    expect(nextPosition(authors, { author: 1, story: 0 })).toEqual({ author: 1, story: 1 });
    expect(nextPosition(authors, { author: 1, story: 1 })).toEqual({ author: 2, story: 0 });
    expect(nextPosition(authors, { author: 2, story: 0 })).toBeNull();
    expect(previousPosition(authors, { author: 2, story: 0 })).toEqual({ author: 1, story: 1 });
    expect(previousPosition(authors, { author: 0, story: 0 })).toBeNull();
  });
});

describe('CreateStorySchema', () => {
  it('prijme cestu <user>/<uuid>.jpg a oreže text', () => {
    const parsed = CreateStorySchema.parse({ path: `${U}/${S}.jpg`, caption: '  ahoj   svet ' });
    expect(parsed.caption).toBe('ahoj svet');
  });

  it('prázdny text = bez textu', () => {
    expect(CreateStorySchema.parse({ path: `${U}/${S}.jpg`, caption: '   ' }).caption).toBeNull();
    expect(normalizeCaption(undefined)).toBeNull();
  });

  it('odmietne zlú cestu, inú príponu a text nad 120 znakov', () => {
    expect(CreateStorySchema.safeParse({ path: `../${S}.jpg` }).success).toBe(false);
    expect(CreateStorySchema.safeParse({ path: `${U}/${S}.png` }).success).toBe(false);
    expect(
      CreateStorySchema.safeParse({ path: `${U}/${S}.jpg`, caption: 'x'.repeat(121) }).success,
    ).toBe(false);
  });

  it('mapuje chyby z DB na kódy pre UI', () => {
    expect(storyErrorFromDb('P0403')).toBe('incognito');
    expect(storyErrorFromDb('P0409')).toBe('too_many');
    expect(storyErrorFromDb('P0429')).toBe('rate_limited');
    expect(storyErrorFromDb('XX000')).toBe('generic');
  });
});
