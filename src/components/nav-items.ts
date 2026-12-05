import { Compass, Heart, Layers, type LucideIcon, MessageCircle, UserRound } from 'lucide-react';

export type NavKey = 'discovery' | 'swipe' | 'likes' | 'chat' | 'profile';

/** Hlavné sekcie appky – spoločné pre spodnú lištu (mobil) aj bočnú navigáciu (desktop). */
export const NAV_ITEMS: readonly { href: string; key: NavKey; Icon: LucideIcon }[] = [
  { href: '/discover', key: 'discovery', Icon: Compass },
  { href: '/swipe', key: 'swipe', Icon: Layers },
  { href: '/likes', key: 'likes', Icon: Heart },
  { href: '/chat', key: 'chat', Icon: MessageCircle },
  { href: '/profile', key: 'profile', Icon: UserRound },
];

export type NavBadges = Partial<Record<NavKey, number>>;
