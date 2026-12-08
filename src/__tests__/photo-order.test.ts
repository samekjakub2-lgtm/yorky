import { describe, expect, it } from 'vitest';

import { isSameOrder, moveBy, moveTo, moveToFront } from '@/features/profile/photo-order';

describe('photo-order', () => {
  const ids = ['a', 'b', 'c', 'd'];

  it('moveToFront presunie fotku na začiatok a zvyšok nechá v poradí', () => {
    expect(moveToFront(ids, 'c')).toEqual(['c', 'a', 'b', 'd']);
    expect(moveToFront(ids, 'a')).toEqual(ids);
    expect(moveToFront(ids, 'x')).toEqual(ids);
  });

  it('moveBy posúva o jedno miesto a na okraji nič nemení', () => {
    expect(moveBy(ids, 'b', -1)).toEqual(['b', 'a', 'c', 'd']);
    expect(moveBy(ids, 'b', 1)).toEqual(['a', 'c', 'b', 'd']);
    expect(moveBy(ids, 'a', -1)).toEqual(ids);
    expect(moveBy(ids, 'd', 1)).toEqual(ids);
    expect(moveBy(ids, 'x', 1)).toEqual(ids);
  });

  it('nemení vstupné pole', () => {
    const input = [...ids];
    moveToFront(input, 'd');
    moveBy(input, 'a', 1);
    expect(input).toEqual(ids);
  });

  it('isSameOrder porovná poradie', () => {
    expect(isSameOrder(ids, [...ids])).toBe(true);
    expect(isSameOrder(ids, moveToFront(ids, 'b'))).toBe(false);
    expect(isSameOrder(ids, ['a', 'b'])).toBe(false);
  });

  it('moveTo presunie fotku na daný index', () => {
    expect(moveTo(ids, 'd', 0)).toEqual(['d', 'a', 'b', 'c']);
    expect(moveTo(ids, 'a', 2)).toEqual(['b', 'c', 'a', 'd']);
    expect(moveTo(ids, 'b', 1)).toEqual(ids);
    expect(moveTo(ids, 'b', 9)).toEqual(ids);
    expect(moveTo(ids, 'x', 0)).toEqual(ids);
  });
});
