export const LIKES_TABS = ['likes', 'taps', 'views'] as const;
export type LikesTab = (typeof LIKES_TABS)[number];

/** Záložka z adresy (napr. /likes?tab=taps z push upozornenia); neznáma = lajky. */
export function parseLikesTab(value: string | string[] | undefined): LikesTab {
  const raw = Array.isArray(value) ? value[0] : value;
  return LIKES_TABS.find((tab) => tab === raw) ?? 'likes';
}
