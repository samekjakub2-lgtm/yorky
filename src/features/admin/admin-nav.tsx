'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';

const ITEMS = [
  { href: '/admin', key: 'dashboard' },
  { href: '/admin/reports', key: 'reports' },
  { href: '/admin/users', key: 'users' },
  { href: '/admin/audit', key: 'audit' },
] as const;

/** Na mobile vodorovné záložky, na desktope bočné menu. */
export function AdminNav() {
  const t = useTranslations('admin.nav');
  const pathname = usePathname();
  return (
    <nav aria-label={t('label')} className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
      <ul className="flex gap-2 md:flex-col md:gap-1">
        {ITEMS.map((item) => {
          const active =
            item.href === '/admin' ? pathname === '/admin' : pathname.startsWith(item.href);
          return (
            <li key={item.href} className="shrink-0">
              <Link
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-11 items-center rounded-xl px-4 text-sm font-semibold whitespace-nowrap ${
                  active ? 'bg-brand text-white' : 'bg-surface md:bg-transparent'
                }`}>
                {t(item.key)}
              </Link>
            </li>
          );
        })}
        <li className="shrink-0 md:mt-4">
          <Link
            href="/discover"
            className="text-muted flex min-h-11 items-center rounded-xl px-4 text-sm whitespace-nowrap">
            {t('backToApp')}
          </Link>
        </li>
      </ul>
    </nav>
  );
}
