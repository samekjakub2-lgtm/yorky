import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { LEGAL_PATHS } from '@/config/legal';

/** Odkazy na verejné právne stránky – pätička úvodu, prihlásenie, právne stránky, profil. */
export function LegalLinks({ className = '' }: { className?: string }) {
  const t = useTranslations('legal.links');
  return (
    <nav aria-label={t('label')} className={className}>
      <ul className="flex flex-wrap gap-x-4">
        {(Object.keys(LEGAL_PATHS) as (keyof typeof LEGAL_PATHS)[]).map((key) => (
          <li key={key}>
            <Link
              href={LEGAL_PATHS[key]}
              className="inline-flex min-h-11 items-center text-xs underline underline-offset-4">
              {t(key)}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
