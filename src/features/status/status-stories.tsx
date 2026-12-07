'use client';

import { Plus } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { type ReactNode, useState } from 'react';

import { OnlineDot } from '@/components/chip';
import { seededGradientClass } from '@/components/gradient-seed';
import { Photo } from '@/components/photo';
import { useMyStatus } from '@/features/status/api';
import { useStatusLabel } from '@/features/status/status-label';
import { StatusSheet } from '@/features/status/status-sheet';

export type StoryPerson = {
  id: string;
  displayName: string;
  status: string;
  isOnline: boolean;
  photoUrl?: string;
};

/** Kruh s koralovo-broskyňovým okrajom (aktívny status) alebo tlmeným okrajom. */
function StoryRing({
  seed,
  name,
  photoUrl,
  active,
  children,
}: {
  seed: string;
  name: string;
  photoUrl?: string;
  active: boolean;
  children?: ReactNode;
}) {
  return (
    <span
      className={`relative flex size-16 shrink-0 items-center justify-center rounded-full p-[2.5px] ${
        active ? 'bg-brand story-glow' : 'bg-black/10 dark:bg-white/15'
      }`}>
      <span className="bg-background flex size-full items-center justify-center rounded-full p-[2px]">
        <span
          className={`${seededGradientClass(seed)} relative flex size-full items-center justify-center overflow-hidden rounded-full text-lg font-bold text-white`}>
          {photoUrl ? <Photo src={photoUrl} alt="" /> : name.trim().charAt(0).toUpperCase()}
        </span>
      </span>
      {children}
    </span>
  );
}

/**
 * Pás „Práve teraz“ nad mriežkou Okolia (štýl stories). Prvý kruh = môj status (otvorí rýchly
 * výber na 2/4 h), ďalej ľudia z už načítaného Okolia s aktívnym statusom v poradí podľa
 * pásma vzdialenosti. Ťuknutie otvorí detail profilu (tam je aj Napísať správu).
 */
export function StatusStories({
  me,
  people,
}: {
  me: { id: string; displayName: string; photoUrl?: string } | null;
  people: readonly StoryPerson[];
}) {
  const t = useTranslations('status');
  const tStories = useTranslations('discovery.stories');
  const myStatus = useMyStatus();
  const label = useStatusLabel();
  const [open, setOpen] = useState(false);
  const myText = myStatus ? label(myStatus.preset, myStatus.text) : null;

  return (
    <section aria-label={tStories('label')} className="-mx-4 mb-3 md:mx-0">
      <ul className="no-scrollbar flex snap-x gap-3 overflow-x-auto px-4 pt-1 pb-2 md:px-0">
        <li className="snap-start">
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label={myText ? t('openActive', { status: myText }) : t('open')}
            className="flex w-[4.5rem] flex-col items-center gap-1.5 rounded-2xl text-center outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]">
            <StoryRing
              seed={me?.id ?? 'me'}
              name={me?.displayName ?? '?'}
              photoUrl={me?.photoUrl}
              active={!!myText}>
              {myText ? null : (
                <span
                  aria-hidden
                  className="bg-brand text-on-brand ring-background absolute -right-0.5 -bottom-0.5 flex size-6 items-center justify-center rounded-full ring-2">
                  <Plus className="size-4" strokeWidth={3} />
                </span>
              )}
            </StoryRing>
            <span className="w-full truncate text-[0.7rem] font-semibold">
              {myText ?? tStories('myStatus')}
            </span>
          </button>
        </li>
        {people.map((person) => (
          <li key={person.id} className="snap-start">
            <Link
              href={`/discover/${person.id}`}
              aria-label={tStories('open', { name: person.displayName, status: person.status })}
              className="flex w-[4.5rem] flex-col items-center gap-1.5 rounded-2xl text-center outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]">
              <StoryRing
                seed={person.id}
                name={person.displayName}
                photoUrl={person.photoUrl}
                active>
                {person.isOnline ? <OnlineDot className="absolute right-0.5 bottom-0.5" /> : null}
              </StoryRing>
              <span className="bg-surface text-foreground relative z-10 -mt-4 max-w-full truncate rounded-full px-1.5 py-0.5 text-[0.65rem] leading-tight font-semibold shadow-sm">
                {person.status}
              </span>
              <span className="text-muted w-full truncate text-[0.7rem]">{person.displayName}</span>
            </Link>
          </li>
        ))}
        {people.length === 0 ? (
          <li className="text-muted flex max-w-[14rem] items-center text-xs leading-snug">
            {tStories('empty')}
          </li>
        ) : null}
      </ul>
      <StatusSheet open={open} onClose={() => setOpen(false)} />
    </section>
  );
}
