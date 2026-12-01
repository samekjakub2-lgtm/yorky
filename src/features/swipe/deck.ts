import type { SwipeCard } from '@/features/swipe/types';

/** Fotky, ktoré treba mať podpísané: všetky z aktuálnej karty + prvé z ďalších `ahead` kariet. */
export function photosToSign(cards: readonly SwipeCard[], ahead: number): string[] {
  const [current, ...rest] = cards;
  return [
    ...(current?.photo_paths ?? []),
    ...rest.slice(0, ahead).flatMap((card) => card.photo_paths.slice(0, 1)),
  ];
}
