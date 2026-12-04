import { describe, expect, it } from 'vitest';

import {
  flyOutX,
  isHorizontalDrag,
  isTap,
  labelOpacity,
  MAX_ROTATION_DEG,
  photoStep,
  releaseDecision,
  rotationFor,
  wheelDragDelta,
} from '@/features/swipe/gesture';
import { photosToSign } from '@/features/swipe/deck';

describe('swipe gestá', () => {
  it('rozlíši ťuknutie a ťah', () => {
    expect(isTap(3, 4)).toBe(true);
    expect(isTap(10, 0)).toBe(false);
    expect(isHorizontalDrag(10, 2)).toBe(true);
    expect(isHorizontalDrag(2, 10)).toBe(false);
    expect(isHorizontalDrag(4, 0)).toBe(false);
  });

  it('rotácia je obmedzená', () => {
    expect(rotationFor(0, 360)).toBe(0);
    expect(rotationFor(10_000, 360)).toBe(MAX_ROTATION_DEG);
    expect(rotationFor(-10_000, 360)).toBe(-MAX_ROTATION_DEG);
    expect(rotationFor(50, 0)).toBe(0);
  });

  it('štítky pribúdajú so smerom', () => {
    expect(labelOpacity(54, 360)).toEqual({ like: 0.5, pass: 0 });
    expect(labelOpacity(-500, 360)).toEqual({ like: 0, pass: 1 });
  });

  it('pod prahom sa karta vráti, nad prahom odletí', () => {
    expect(releaseDecision(50, 0.1, 360)).toBeNull();
    expect(releaseDecision(120, 0, 360)).toBe('like');
    expect(releaseDecision(-120, 0, 360)).toBe('pass');
  });

  it('rýchle švihnutie odletí aj pri krátkom ťahu, iba v smere posunu', () => {
    expect(releaseDecision(40, 0.8, 360)).toBe('like');
    expect(releaseDecision(-40, -0.8, 360)).toBe('pass');
    expect(releaseDecision(40, -0.8, 360)).toBeNull();
    expect(releaseDecision(0, 0.8, 360)).toBeNull();
  });

  it('odlet mimo obrazovky a prepínanie fotiek', () => {
    expect(flyOutX('like', 400)).toBeGreaterThan(400);
    expect(flyOutX('pass', 400)).toBeLessThan(-400);
    expect(photoStep(10, 300)).toBe(-1);
    expect(photoStep(200, 300)).toBe(1);
  });
});

describe('photosToSign', () => {
  const card = (id: string, photos: string[]) =>
    ({ id, photo_paths: photos }) as unknown as import('@/features/swipe/types').SwipeCard;

  it('všetky fotky aktuálnej karty a prvé fotky ďalších', () => {
    const cards = [
      card('a', ['a1', 'a2']),
      card('b', ['b1', 'b2']),
      card('c', []),
      card('d', ['d1']),
    ];
    expect(photosToSign(cards, 2)).toEqual(['a1', 'a2', 'b1']);
    expect(photosToSign([], 3)).toEqual([]);
  });
});

describe('wheelDragDelta (touchpad)', () => {
  it('vodorovný posun prstov doľava ťahá kartu doľava', () => {
    expect(wheelDragDelta(30, 2, 0)).toBe(-30);
    expect(wheelDragDelta(-30, 2, 0)).toBe(30);
  });
  it('zvislý pohyb ignoruje', () => {
    expect(wheelDragDelta(5, 40, 0)).toBe(0);
    expect(wheelDragDelta(0, 0, 0)).toBe(0);
  });
  it('prepočíta riadky na px', () => {
    expect(wheelDragDelta(3, 0, 1)).toBe(-48);
  });
});
