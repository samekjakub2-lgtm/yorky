import Link from 'next/link';
import type { ReactNode } from 'react';

import { CONTACT, LEGAL_PATHS, LEGAL_VALUES } from '@/config/legal';

const LINK_CLASS = 'font-medium underline underline-offset-4';

type Chunks = (chunks: ReactNode) => ReactNode;

/**
 * Značky a premenné pre právne texty v prekladoch (`t.rich`):
 * <b>, <mail>, <terms>, <privacy>, <contact> a údaje prevádzkovateľa z `src/config/legal.ts`.
 * `newTab` otvorí dokument v novej karte – aby sa nestratil rozpísaný formulár.
 */
export function legalRichValues({ newTab = false }: { newTab?: boolean } = {}) {
  const target = newTab ? { target: '_blank', rel: 'noopener' } : {};
  const docLink = (href: string): Chunks =>
    function DocLink(chunks) {
      return (
        <Link href={href} className={LINK_CLASS} {...target}>
          {chunks}
        </Link>
      );
    };
  return {
    ...LEGAL_VALUES,
    b: ((chunks) => <strong className="font-semibold">{chunks}</strong>) satisfies Chunks,
    mail: ((chunks) => (
      <a href={`mailto:${CONTACT.supportEmail}`} className={LINK_CLASS}>
        {chunks}
      </a>
    )) satisfies Chunks,
    terms: docLink(LEGAL_PATHS.terms),
    privacy: docLink(LEGAL_PATHS.privacy),
    contact: docLink(LEGAL_PATHS.contact),
  };
}
