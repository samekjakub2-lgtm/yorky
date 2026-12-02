'use client';

import { Compass, Heart, Layers, type LucideIcon, MessageCircle, UserRound } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';

const ITEMS: readonly {
  href: string;
  key: 'discovery' | 'swipe' | 'likes' | 'chat' | 'profile';
  Icon: LucideIcon;
}[] = [
  { href: '/discover', key: 'discovery', Icon: Compass },
  { href: '/swipe', key: 'swipe', Icon: Layers },
  { href: '/likes', key: 'likes', Icon: Heart },
  { href: '/chat', key: 'chat', Icon: MessageCircle },
  { href: '/profile', key: 'profile', Icon: UserRound },
];

type BottomNavProps = {
  /** Počty na odznakoch kariet (napr. neprečítané správy); 0 = bez odznaku. */
  badges?: Partial<Record<(typeof ITEMS)[number]['key'], number>>;
};

/** Spodná navigácia – ovládanie palcom, rešpektuje safe-area (CLAUDE.md, pravidlo 5). */
export function BottomNav({ badges = {} }: BottomNavProps) {
  const t = useTranslations('common.tabs');
  const pathname = usePathname();

  return (
    <nav
      aria-label={t('label')}
      className="bg-background/95 fixed inset-x-0 bottom-0 z-10 border-t border-black/5 pb-[env(safe-area-inset-bottom)] backdrop-blur dark:border-white/10">
      <ul className="mx-auto flex max-w-md">
        {ITEMS.map(({ href, key, Icon }) => {
          const active = pathname.startsWith(href);
          const badge = badges[key] ?? 0;
          return (
            <li key={href} className="flex-1">
              <Link
                href={href}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-14 flex-col items-center justify-center gap-0.5 pt-1 text-[11px] font-semibold ${
                  active ? 'text-accent' : 'text-muted'
                }`}>
                <span className="relative">
                  <Icon aria-hidden className="size-6" strokeWidth={active ? 2.4 : 2} />
                  {badge > 0 ? (
                    <span
                      aria-hidden
                      className="bg-accent text-on-accent absolute -top-1.5 -right-2.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[10px] leading-none font-bold">
                      {badge > 99 ? '99+' : badge}
                    </span>
                  ) : null}
                </span>
                {t(key)}
                {/* Aktívna karta: krátka dúhová čiarka (decentný queer akcent). */}
                <span
                  aria-hidden
                  className={`h-[3px] w-4 rounded-full ${active ? 'bg-pride' : 'bg-transparent'}`}
                />
                {badge > 0 ? <span className="sr-only">{t('badge', { count: badge })}</span> : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
