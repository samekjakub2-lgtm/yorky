import {
  BookOpen,
  Compass,
  Heart,
  Layers,
  type LucideIcon,
  MessageCircle,
  UserRound,
} from 'lucide-react';

import { GUIDE_PATHS } from '@/features/seo/paths';
import type { Locale } from '@/i18n/config';

export type NavKey = 'discovery' | 'swipe' | 'likes' | 'chat' | 'guide' | 'profile';

type NavItem = {
  /** Cesta; verejný obsah má jazykovú adresu (SK bez prefixu, CZ pod `/cs`). */
  href: string | Readonly<Record<Locale, string>>;
  key: NavKey;
  Icon: LucideIcon;
};

/** Hlavné sekcie appky – spoločné pre spodnú lištu (mobil) aj bočnú navigáciu (desktop). */
export const NAV_ITEMS: readonly NavItem[] = [
  { href: '/discover', key: 'discovery', Icon: Compass },
  { href: '/swipe', key: 'swipe', Icon: Layers },
  { href: '/likes', key: 'likes', Icon: Heart },
  { href: '/chat', key: 'chat', Icon: MessageCircle },
  // Články a novinky (Sprievodca) – verejná stránka mimo appky, otvára sa v rovnakom okne.
  { href: GUIDE_PATHS, key: 'guide', Icon: BookOpen },
  { href: '/profile', key: 'profile', Icon: UserRound },
];

export function navHref(item: NavItem, locale: Locale): string {
  return typeof item.href === 'string' ? item.href : item.href[locale];
}

export type NavBadges = Partial<Record<NavKey, number>>;
