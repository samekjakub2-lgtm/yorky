import { getFormatter, getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { legalRichValues } from '@/features/legal/rich-text';

export type LegalNamespace = 'legalTerms' | 'legalPrivacy' | 'legalContact';

type Section = { title: string; items: Record<string, string> };

/**
 * Kľúče sekcií sú dynamické (štruktúra prekladu), preto translator zužujeme na
 * reťazcové kľúče iba tu. Parita SK/CZ a premenné stráži test i18n-parity.
 */
type LooseTranslator = {
  (key: string): string;
  rich: (key: string, values: ReturnType<typeof legalRichValues>) => ReactNode;
  raw: (key: string) => unknown;
};

/** Položky sekcie: `li*` = odrážky (zoskupené do zoznamu), ostatné = odseky. */
function groupItems(keys: string[]): { list: boolean; keys: string[] }[] {
  const groups: { list: boolean; keys: string[] }[] = [];
  for (const key of keys) {
    const list = key.startsWith('li');
    const last = groups.at(-1);
    if (last && last.list === list && list) last.keys.push(key);
    else groups.push({ list, keys: [key] });
  }
  return groups;
}

/**
 * Právny dokument z prekladov: nadpis, dátum účinnosti, obsah a sekcie.
 * `after` vloží ďalší obsah za danú sekciu (napr. tabuľku sprostredkovateľov).
 */
export async function LegalDocument({
  namespace,
  version,
  after = {},
}: {
  namespace: LegalNamespace;
  version?: string;
  after?: Record<string, ReactNode>;
}) {
  const t = (await getTranslations(namespace)) as unknown as LooseTranslator;
  const tLegal = await getTranslations('legal');
  const format = await getFormatter();
  const sections = t.raw('sections') as Record<string, Section>;
  const keys = Object.keys(sections);
  const values = legalRichValues();

  return (
    <article className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl leading-tight font-extrabold tracking-tight text-balance">
          {t('title')}
        </h1>
        {version ? (
          <p className="text-muted text-sm">
            {tLegal('effectiveFrom', {
              date: format.dateTime(new Date(`${version}T00:00:00Z`), {
                dateStyle: 'long',
                timeZone: 'UTC',
              }),
            })}
          </p>
        ) : null}
      </header>

      {keys.length > 3 ? (
        <nav aria-label={tLegal('toc')} className="bg-surface rounded-2xl p-4">
          <p className="mb-1 text-sm font-semibold">{tLegal('toc')}</p>
          <ol className="flex flex-col">
            {keys.map((key) => (
              <li key={key}>
                <a
                  href={`#${key}`}
                  className="inline-flex min-h-11 items-center text-sm underline-offset-4 hover:underline">
                  {t(`sections.${key}.title`)}
                </a>
              </li>
            ))}
          </ol>
        </nav>
      ) : null}

      {keys.map((key) => (
        <section key={key} id={key} aria-labelledby={`${key}-title`} className="scroll-mt-4">
          <h2 id={`${key}-title`} className="mb-3 text-xl font-bold text-balance">
            {t(`sections.${key}.title`)}
          </h2>
          <div className="flex flex-col gap-3 leading-relaxed">
            {groupItems(Object.keys(sections[key].items)).map((group) =>
              group.list ? (
                <ul key={group.keys[0]} className="flex list-disc flex-col gap-2 pl-5">
                  {group.keys.map((item) => (
                    <li key={item}>{t.rich(`sections.${key}.items.${item}`, values)}</li>
                  ))}
                </ul>
              ) : (
                <p key={group.keys[0]}>
                  {t.rich(`sections.${key}.items.${group.keys[0]}`, values)}
                </p>
              ),
            )}
          </div>
          {after[key]}
        </section>
      ))}
    </article>
  );
}
