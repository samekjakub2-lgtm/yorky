'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';

import { BrandMark } from '@/components/brand-mark';
import { type NavBadges, NAV_ITEMS, navHref } from '@/components/nav-items';

/**
 * Bočná navigácia pre tablet a desktop (od `md`); na mobile ju nahrádza spodná lišta.
 * `md` = úzka lišta s ikonami a krátkym popisom, `lg` = široká s logom a názvami sekcií.
 */
export function SideNav({ badges = {} }: { badges?: NavBadges }) {
  const t = useTranslations('common.tabs');
  const tCommon = useTranslations('common');
  const pathname = usePathname();
  const locale = useLocale();

  return (
    <nav
      aria-label={t('label')}
      className="bg-background fixed inset-y-0 left-0 z-10 hidden w-20 flex-col border-r border-black/5 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] pl-[env(safe-area-inset-left)] md:flex lg:w-64 dark:border-white/10">
      <div aria-hidden className="bg-pride absolute inset-x-0 top-0 h-1" />
      <Link
        href="/discover"
        className="mx-auto mb-6 flex min-h-11 items-center gap-3 lg:mx-0 lg:px-6">
        <BrandMark className="size-10 rounded-xl" />
        <span className="sr-only text-xl font-extrabold tracking-tight lg:not-sr-only">
          {tCommon('appName')}
        </span>
      </Link>
      <ul className="flex flex-col gap-1 px-2 lg:px-3">
        {NAV_ITEMS.map((item) => {
          const { key, Icon } = item;
          const href = navHref(item, locale);
          const active = pathname.startsWith(href);
          const badge = badges[key] ?? 0;
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-2xl text-[11px] font-semibold transition-colors lg:min-h-12 lg:flex-row lg:justify-start lg:gap-3 lg:px-3 lg:text-base ${
                  active
                    ? 'bg-accent-soft text-accent'
                    : 'text-muted hover:bg-surface hover:text-foreground'
                }`}>
                <span className="relative">
                  <Icon aria-hidden className="size-6" strokeWidth={active ? 2.4 : 2} />
                  {badge > 0 ? (
                    <span
                      aria-hidden
                      className="bg-accent text-on-accent absolute -top-1.5 -right-2.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[10px] leading-none font-bold lg:hidden">
                      {badge > 99 ? '99+' : badge}
                    </span>
                  ) : null}
                </span>
                <span className="lg:flex-1">{t(key)}</span>
                {badge > 0 ? (
                  <span
                    aria-hidden
                    className="bg-accent text-on-accent hidden h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-xs font-bold lg:flex">
                    {badge > 99 ? '99+' : badge}
                  </span>
                ) : null}
                {badge > 0 ? <span className="sr-only">{t('badge', { count: badge })}</span> : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
