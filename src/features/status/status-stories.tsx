'use client';

import { Eye, ImagePlus, Plus, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { type ReactNode, useState } from 'react';

import { BottomSheet } from '@/components/bottom-sheet';
import { OnlineDot } from '@/components/chip';
import { seededGradientClass } from '@/components/gradient-seed';
import { Photo } from '@/components/photo';
import { MAX_STORIES } from '@/features/discovery/nearby-highlights';
import { useMyStatus } from '@/features/status/api';
import { useStatusLabel } from '@/features/status/status-label';
import { StatusSheet } from '@/features/status/status-sheet';
import { firstUnseenIndex, type StoryAuthor, type StoryPosition } from '@/features/stories/group';
import { MAX_ACTIVE_STORIES } from '@/features/stories/schemas';
import { StoryComposer } from '@/features/stories/story-composer';
import { StoryViewer } from '@/features/stories/story-viewer';

export type StoryPerson = {
  id: string;
  displayName: string;
  status: string | null;
  isOnline: boolean;
  photoUrl?: string;
};

type RingTone = 'story' | 'seen' | 'status' | 'none';

/**
 * Kruh: svietiaci koralovo-broskyňový = nepozretý príbeh, šedý = pozretý, jemný značkový =
 * iba status, tlmený = nič.
 */
function StoryRing({
  seed,
  name,
  photoUrl,
  tone,
  children,
}: {
  seed: string;
  name: string;
  photoUrl?: string;
  tone: RingTone;
  children?: ReactNode;
}) {
  const ring = {
    story: 'bg-brand story-glow',
    seen: 'bg-black/25 dark:bg-white/35',
    status: 'bg-brand opacity-90',
    none: 'bg-black/10 dark:bg-white/15',
  }[tone];
  return (
    <span
      className={`relative flex size-16 shrink-0 items-center justify-center rounded-full p-[2.5px] ${ring}`}>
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

const itemClass =
  'flex w-[4.5rem] flex-col items-center gap-1.5 rounded-2xl text-center outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]';

function StatusBubble({ text }: { text: string }) {
  return (
    <span className="bg-surface text-foreground relative z-10 -mt-4 max-w-full truncate rounded-full px-1.5 py-0.5 text-[0.65rem] leading-tight font-semibold shadow-sm">
      {text}
    </span>
  );
}

/**
 * Pás „Práve teraz“ nad mriežkou Okolia (štýl IG stories). Prvý kruh = ja (menu: pridať príbeh,
 * pozrieť moje, nastaviť status). Ďalej ľudia s príbehom (nepozreté skôr) – ťuknutie otvorí
 * prehrávač; potom ľudia iba so statusom – ťuknutie otvorí profil. Poradie určuje server
 * (pásmo vzdialenosti), klient nič nepočíta.
 */
export function StatusStories({
  me,
  people,
  storyAuthors,
  photoUrlOf,
}: {
  me: { id: string; displayName: string; photoUrl?: string } | null;
  /** Ľudia z načítaného Okolia (status a online stav). */
  people: readonly StoryPerson[];
  /** Autori príbehov v poradí zo servera (môj prvý, ak nejaký mám). */
  storyAuthors: readonly StoryAuthor[];
  photoUrlOf: (path: string | null | undefined) => string | undefined;
}) {
  const t = useTranslations('status');
  const tStories = useTranslations('stories');
  const tStrip = useTranslations('discovery.stories');
  const tCommon = useTranslations('common');
  const myStatus = useMyStatus();
  const label = useStatusLabel();
  const [menuOpen, setMenuOpen] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const [composerOpen, setComposerOpen] = useState(false);
  const [viewing, setViewing] = useState<StoryPosition | null>(null);
  const myText = myStatus ? label(myStatus.preset, myStatus.text) : null;

  const mine = storyAuthors.find((a) => a.isMine);
  const myStoryCount = mine?.stories.length ?? 0;
  const peopleById = new Map(people.map((p) => [p.id, p]));
  const withStory = new Set(storyAuthors.map((a) => a.userId));
  const statusOnly = people.filter((p) => p.status && !withStory.has(p.id)).slice(0, MAX_STORIES);
  const others = storyAuthors.filter((a) => !a.isMine);

  const openAuthor = (author: StoryAuthor, fromStart = false) => {
    const index = storyAuthors.indexOf(author);
    if (index === -1) return;
    setViewing({ author: index, story: fromStart ? 0 : firstUnseenIndex(author) });
  };

  const myTone: RingTone = mine ? 'story' : myText ? 'status' : 'none';

  return (
    <section aria-label={tStrip('label')} className="-mx-4 mb-3 md:mx-0">
      <ul className="no-scrollbar flex snap-x gap-3 overflow-x-auto px-4 pt-1 pb-2 md:px-0">
        <li className="snap-start">
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label={
              mine ? tStories('openMyMenuActive', { count: myStoryCount }) : tStories('openMyMenu')
            }
            className={itemClass}>
            <StoryRing
              seed={me?.id ?? 'me'}
              name={me?.displayName ?? '?'}
              photoUrl={me?.photoUrl}
              tone={myTone}>
              {myStoryCount < MAX_ACTIVE_STORIES ? (
                <span
                  aria-hidden
                  className="bg-brand text-on-brand ring-background absolute -right-0.5 -bottom-0.5 flex size-6 items-center justify-center rounded-full ring-2">
                  <Plus className="size-4" strokeWidth={3} />
                </span>
              ) : null}
            </StoryRing>
            {myText ? <StatusBubble text={myText} /> : null}
            <span className="w-full truncate text-[0.7rem] font-semibold">
              {tStories('myStory')}
            </span>
          </button>
        </li>
        {others.map((author) => {
          const person = peopleById.get(author.userId);
          const photoUrl = person?.photoUrl ?? photoUrlOf(author.avatarPath);
          return (
            <li key={author.userId} className="snap-start">
              <button
                type="button"
                onClick={() => openAuthor(author)}
                aria-label={tStories(author.allSeen ? 'openSeen' : 'openNew', {
                  name: author.displayName,
                  count: author.stories.length,
                })}
                className={itemClass}>
                <StoryRing
                  seed={author.userId}
                  name={author.displayName}
                  photoUrl={photoUrl}
                  tone={author.allSeen ? 'seen' : 'story'}>
                  {person?.isOnline ? (
                    <OnlineDot className="absolute right-0.5 bottom-0.5" />
                  ) : null}
                </StoryRing>
                {person?.status ? <StatusBubble text={person.status} /> : null}
                <span className="text-muted w-full truncate text-[0.7rem]">
                  {author.displayName}
                </span>
              </button>
            </li>
          );
        })}
        {statusOnly.map((person) => (
          <li key={person.id} className="snap-start">
            <Link
              href={`/discover/${person.id}`}
              aria-label={tStrip('open', { name: person.displayName, status: person.status ?? '' })}
              className={itemClass}>
              <StoryRing
                seed={person.id}
                name={person.displayName}
                photoUrl={person.photoUrl}
                tone="status">
                {person.isOnline ? <OnlineDot className="absolute right-0.5 bottom-0.5" /> : null}
              </StoryRing>
              {person.status ? <StatusBubble text={person.status} /> : null}
              <span className="text-muted w-full truncate text-[0.7rem]">{person.displayName}</span>
            </Link>
          </li>
        ))}
        {others.length === 0 && statusOnly.length === 0 ? (
          <li className="text-muted flex max-w-[14rem] items-center text-xs leading-snug">
            {tStories('empty')}
          </li>
        ) : null}
      </ul>

      <BottomSheet
        open={menuOpen}
        title={tStories('menuTitle')}
        closeLabel={tCommon('close')}
        onClose={() => setMenuOpen(false)}>
        <ul className="flex flex-col gap-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))]">
          <li>
            <MenuButton
              icon={<ImagePlus aria-hidden className="size-5" />}
              label={tStories('add')}
              hint={
                myStoryCount >= MAX_ACTIVE_STORIES
                  ? tStories('limitReached', { max: MAX_ACTIVE_STORIES })
                  : tStories('addHint')
              }
              disabled={myStoryCount >= MAX_ACTIVE_STORIES || !me}
              onClick={() => {
                setMenuOpen(false);
                setComposerOpen(true);
              }}
            />
          </li>
          {mine ? (
            <li>
              <MenuButton
                icon={<Eye aria-hidden className="size-5" />}
                label={tStories('viewMine', { count: myStoryCount })}
                hint={tStories('viewMineHint')}
                onClick={() => {
                  setMenuOpen(false);
                  openAuthor(mine, true);
                }}
              />
            </li>
          ) : null}
          <li>
            <MenuButton
              icon={<Sparkles aria-hidden className="size-5" />}
              label={myText ? tStories('editStatus') : tStories('setStatus')}
              hint={myText ?? t('hint')}
              onClick={() => {
                setMenuOpen(false);
                setStatusOpen(true);
              }}
            />
          </li>
        </ul>
      </BottomSheet>
      <StatusSheet open={statusOpen} onClose={() => setStatusOpen(false)} />
      <StoryComposer open={composerOpen} userId={me?.id} onClose={() => setComposerOpen(false)} />
      <StoryViewer
        authors={storyAuthors}
        start={viewing}
        photoUrlOf={photoUrlOf}
        onClose={() => setViewing(null)}
      />
    </section>
  );
}

function MenuButton({
  icon,
  label,
  hint,
  disabled,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  hint: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="bg-surface flex min-h-14 w-full items-center gap-3 rounded-2xl px-4 py-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] disabled:opacity-50">
      <span className="bg-accent-soft text-accent flex size-10 shrink-0 items-center justify-center rounded-full">
        {icon}
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold">{label}</span>
        <span className="text-muted block truncate text-xs">{hint}</span>
      </span>
    </button>
  );
}
