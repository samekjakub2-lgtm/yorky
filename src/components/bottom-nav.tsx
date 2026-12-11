'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';

import { type NavBadges, NAV_ITEMS, navHref } from '@/components/nav-items';

type BottomNavProps = {
  /** Počty na odznakoch kariet (napr. neprečítané správy); 0 = bez odznaku. */
  badges?: NavBadges;
};

/**
 * Spodná navigácia – ovládanie palcom, rešpektuje safe-area (CLAUDE.md, pravidlo 5).
 * Od šírky `md` ju nahrádza bočná navigácia (`SideNav`).
 */
export function BottomNav({ badges = {} }: BottomNavProps) {
  const t = useTranslations('common.tabs');
  const pathname = usePathname();
  const locale = useLocale();

  return (
    <nav
      aria-label={t('label')}
      // Kým sa píše do textového poľa, lištu skryje CSS (`--bottom-nav` v globals.css).
      data-bottom-nav
      className="bg-background/95 fixed inset-x-0 bottom-0 z-10 border-t border-black/5 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden dark:border-white/10">
      <ul className="mx-auto flex max-w-md">
        {NAV_ITEMS.map((item) => {
          const { key, Icon } = item;
          const href = navHref(item, locale);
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
