'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';

const ITEMS = [
  { href: '/admin', key: 'dashboard' },
  { href: '/admin/reports', key: 'reports' },
  { href: '/admin/verifications', key: 'verifications' },
  { href: '/admin/users', key: 'users' },
  { href: '/admin/audit', key: 'audit' },
  { href: '/admin/moznosti', key: 'options', adminOnly: true },
] as const;

/** Na mobile vodorovné záložky, na desktope bočné menu. */
export function AdminNav({
  pendingVerifications,
  isAdmin,
}: {
  pendingVerifications: number;
  /** Moderátor nevidí admin-only položky (stránka by mu aj tak vrátila 404). */
  isAdmin: boolean;
}) {
  const t = useTranslations('admin.nav');
  const pathname = usePathname();
  return (
    <nav aria-label={t('label')} className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
      <ul className="flex gap-2 md:flex-col md:gap-1">
        {ITEMS.filter((item) => isAdmin || !('adminOnly' in item)).map((item) => {
          const active =
            item.href === '/admin' ? pathname === '/admin' : pathname.startsWith(item.href);
          return (
            <li key={item.href} className="shrink-0">
              <Link
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-11 items-center rounded-xl px-4 text-sm font-semibold whitespace-nowrap ${
                  active ? 'bg-brand text-on-brand' : 'bg-surface md:bg-transparent'
                }`}>
                {t(item.key)}
                {item.key === 'verifications' && pendingVerifications > 0 ? (
                  <span
                    aria-label={t('pendingCount', { count: pendingVerifications })}
                    className={`ml-2 rounded-full px-2 py-0.5 text-xs ${
                      active ? 'bg-white/25' : 'bg-accent text-on-accent'
                    }`}>
                    {pendingVerifications}
                  </span>
                ) : null}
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
