'use client';

import { ChevronLeft, ChevronRight, Eye, Flag, MessageCircle, Trash2, User, X } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

import { Button } from '@/components/button';
import { seededGradientClass } from '@/components/gradient-seed';
import { Photo } from '@/components/photo';
import { VerifiedBadge } from '@/components/verified-badge';
import { formatDistanceBucket } from '@/features/discovery/distance';
import { ActionNotice, useTileActions } from '@/features/discovery/tile-actions';
import { REPORT_REASONS, useReportUser } from '@/features/safety/api';
import {
  useDeleteStory,
  useMarkStoryViewed,
  useMyStories,
  useStoryPhotoUrl,
} from '@/features/stories/api';
import {
  nextPosition,
  previousPosition,
  type StoryAuthor,
  type StoryPosition,
} from '@/features/stories/group';
import { StoryViewersPanel } from '@/features/stories/story-viewers-panel';

/** Ako dlho sa ukazuje jeden príbeh. */
export const STORY_DURATION_MS = 5_000;
/** Podržanie dlhšie ako toto = pauza, nie ťuknutie. */
const HOLD_MS = 220;
/** Potiahnutie dole o viac ako toto zatvorí prehrávač. */
const SWIPE_CLOSE_PX = 90;

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return reduced;
}

/**
 * Prehrávač príbehov na celú obrazovku (natívny `<dialog>`). Ťuknutie vpravo/vľavo prepína,
 * podržanie pozastaví, potiahnutie dole zatvorí; šípky a Esc na klávesnici. Pásik priebehu sa
 * hýbe cez `element.style` (CSP nepovolí atribút style). Pri `prefers-reduced-motion` sa príbeh
 * sám neposunie. Fotka sa načíta až pri zobrazení (podpísaná URL na 60 s).
 */
export function StoryViewer({
  authors,
  start,
  photoUrlOf,
  onClose,
}: {
  authors: readonly StoryAuthor[];
  start: StoryPosition | null;
  photoUrlOf: (path: string | null | undefined) => string | undefined;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const open = start !== null;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      className="m-0 h-dvh max-h-none w-full max-w-none bg-black p-0 text-white backdrop:bg-black">
      {start ? (
        <StoryPlayer
          key={`${start.author}-${start.story}`}
          authors={authors}
          start={start}
          photoUrlOf={photoUrlOf}
          onClose={onClose}
        />
      ) : null}
    </dialog>
  );
}

function StoryPlayer({
  authors,
  start,
  photoUrlOf,
  onClose,
}: {
  authors: readonly StoryAuthor[];
  start: StoryPosition;
  photoUrlOf: (path: string | null | undefined) => string | undefined;
  onClose: () => void;
}) {
  const t = useTranslations('stories');
  const tDiscovery = useTranslations('discovery');
  const tSafety = useTranslations('safety');
  const tCommon = useTranslations('common');
  const tVerification = useTranslations('verification');
  const reducedMotion = usePrefersReducedMotion();
  const [position, setPosition] = useState(start);
  const [held, setHeld] = useState(false);
  const [panel, setPanel] = useState<'none' | 'report' | 'delete' | 'viewers'>('none');
  const [loaded, setLoaded] = useState(false);
  const barRef = useRef<HTMLSpanElement>(null);
  const elapsedRef = useRef(0);
  const pointerRef = useRef<{ x: number; y: number; at: number } | null>(null);
  const holdTimer = useRef<number | null>(null);

  const author = authors[position.author];
  const story = author?.stories[position.story];
  const photoUrl = useStoryPhotoUrl(story?.photoPath ?? null);
  const { mutate: markViewed } = useMarkStoryViewed();
  const myStories = useMyStories();
  const deleteStory = useDeleteStory();
  const report = useReportUser();
  const actions = useTileActions();

  const paused = held || panel !== 'none' || !loaded;

  const goTo = useCallback(
    (next: StoryPosition | null) => {
      if (!next) {
        onClose();
        return;
      }
      elapsedRef.current = 0;
      setLoaded(false);
      setPanel('none');
      setPosition(next);
    },
    [onClose],
  );
  const goNext = useCallback(
    () => goTo(nextPosition(authors, position)),
    [authors, position, goTo],
  );
  const goPrevious = useCallback(() => {
    const previous = previousPosition(authors, position);
    if (previous) goTo(previous);
    else elapsedRef.current = 0;
  }, [authors, position, goTo]);

  // Zobrazenie sa zapíše, až keď sa fotka naozaj ukáže (nie vlastné, nie opakovane).
  useEffect(() => {
    if (loaded && story && author && !author.isMine && !story.seen) markViewed(story.id);
  }, [loaded, story, author, markViewed]);

  // Priebeh: requestAnimationFrame, pásik cez element.style.transform (layout effect – nový
  // pásik sa nikdy neukáže plný ani na jeden snímok).
  useLayoutEffect(() => {
    const bar = barRef.current;
    if (bar) bar.style.transform = `scaleX(${elapsedRef.current / STORY_DURATION_MS})`;
    if (paused || reducedMotion) return;
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      elapsedRef.current += now - last;
      last = now;
      const progress = Math.min(1, elapsedRef.current / STORY_DURATION_MS);
      if (barRef.current) barRef.current.style.transform = `scaleX(${progress})`;
      if (progress >= 1) {
        goNext();
        return;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [paused, reducedMotion, goNext, position]);

  // Klávesnica: šípky prepínajú (Esc zatvorí natívny dialóg sám).
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (panel !== 'none') return;
      if (event.key === 'ArrowRight') goNext();
      if (event.key === 'ArrowLeft') goPrevious();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [goNext, goPrevious, panel]);

  if (!author || !story) return null;

  const viewCount = author.isMine
    ? myStories.data?.find((s) => s.id === story.id)?.view_count
    : undefined;

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    pointerRef.current = { x: event.clientX, y: event.clientY, at: Date.now() };
    holdTimer.current = window.setTimeout(() => setHeld(true), HOLD_MS);
  };
  const onPointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    if (holdTimer.current) window.clearTimeout(holdTimer.current);
    const startPoint = pointerRef.current;
    pointerRef.current = null;
    const wasHeld = held;
    setHeld(false);
    if (!startPoint) return;
    const dy = event.clientY - startPoint.y;
    if (dy > SWIPE_CLOSE_PX) {
      onClose();
      return;
    }
    if (wasHeld || Math.abs(event.clientX - startPoint.x) > 30) return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (event.clientX - rect.left < rect.width / 3) goPrevious();
    else goNext();
  };
  const onPointerCancel = () => {
    if (holdTimer.current) window.clearTimeout(holdTimer.current);
    pointerRef.current = null;
    setHeld(false);
  };

  const onReport = async (reason: (typeof REPORT_REASONS)[number]) => {
    try {
      await report.mutateAsync({ reportedId: author.userId, reason, storyId: story.id });
      setPanel('none');
      actions.setNotice(t('reported'));
    } catch {
      actions.setNotice(tCommon('errors.generic'));
    }
  };

  const onDelete = async () => {
    try {
      await deleteStory.mutateAsync(story.id);
      onClose();
    } catch {
      actions.setNotice(tCommon('errors.generic'));
    }
  };

  const avatarUrl = photoUrlOf(author.avatarPath);
  const meta = [
    author.age !== null ? String(author.age) : null,
    author.isMine ? null : formatDistanceBucket(tDiscovery, author.distanceBucketKm),
  ].filter(Boolean);

  const avatar = (
    <span
      className={`${seededGradientClass(author.userId)} flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-full text-sm font-bold`}>
      {avatarUrl ? (
        <Photo src={avatarUrl} alt="" />
      ) : (
        author.displayName.trim().charAt(0).toUpperCase()
      )}
    </span>
  );

  return (
    <div className="flex h-full items-center justify-center md:gap-4">
      <button
        type="button"
        onClick={goPrevious}
        aria-label={t('previous')}
        className="hidden size-12 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 md:flex">
        <ChevronLeft aria-hidden className="size-6" />
      </button>

      <section
        aria-roledescription={t('roleDescription')}
        aria-label={t('storyOf', {
          name: author.displayName,
          index: position.story + 1,
          count: author.stories.length,
        })}
        className="relative flex h-full w-full flex-col overflow-hidden bg-neutral-900 md:aspect-[9/16] md:h-[min(92dvh,56rem)] md:w-auto md:rounded-3xl">
        {/* Fotka + plocha na ťuknutie/podržanie/potiahnutie */}
        <div
          className="absolute inset-0 touch-none select-none"
          onPointerDown={onPointerDown}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerCancel}
          onPointerLeave={onPointerCancel}
          onContextMenu={(event) => event.preventDefault()}>
          {photoUrl.data ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={photoUrl.data}
              alt={story.caption ?? t('photoAlt', { name: author.displayName })}
              referrerPolicy="no-referrer"
              draggable={false}
              onLoad={() => setLoaded(true)}
              className="size-full object-cover md:object-contain"
            />
          ) : photoUrl.isError ? (
            <p className="flex size-full items-center justify-center p-8 text-center text-sm">
              {t('loadFailed')}
            </p>
          ) : (
            <p className="flex size-full items-center justify-center text-sm text-white/70">
              {tCommon('loading')}
            </p>
          )}
        </div>

        {/* Pásiky priebehu + hlavička */}
        <header className="pointer-events-none relative z-10 bg-gradient-to-b from-black/60 to-transparent px-3 pt-[calc(env(safe-area-inset-top)+0.5rem)] pb-6">
          <div className="flex gap-1" aria-hidden>
            {author.stories.map((s, i) => (
              <span key={s.id} className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/30">
                {i < position.story ? (
                  <span className="block h-full w-full bg-white" />
                ) : i === position.story ? (
                  <span ref={barRef} className="block h-full w-full origin-left bg-white" />
                ) : null}
              </span>
            ))}
          </div>
          <div className="mt-3 flex items-center gap-2">
            {author.isMine ? (
              avatar
            ) : (
              <Link
                href={`/discover/${author.userId}`}
                aria-label={t('openAuthorProfile', { name: author.displayName })}
                className="pointer-events-auto -m-1 flex size-11 shrink-0 items-center justify-center rounded-full">
                {avatar}
              </Link>
            )}
            <p className="min-w-0 flex-1 truncate text-sm font-semibold">
              {author.isMine ? t('mine') : author.displayName}
              {author.isVerified ? (
                <VerifiedBadge
                  size="sm"
                  label={tVerification('badge')}
                  className="ml-1 inline-flex align-[-2px]"
                />
              ) : null}
              {meta.length > 0 ? (
                <span className="ml-2 font-normal text-white/75">{meta.join(' · ')}</span>
              ) : null}
            </p>
            {held || (reducedMotion && loaded) ? (
              <span className="rounded-full bg-black/40 px-2 py-0.5 text-[0.7rem]">
                {held ? t('paused') : t('tapToContinue')}
              </span>
            ) : null}
            <button
              type="button"
              onClick={onClose}
              aria-label={tCommon('close')}
              className="pointer-events-auto -mr-1 flex size-11 items-center justify-center rounded-full">
              <X aria-hidden className="size-6" />
            </button>
          </div>
        </header>

        <div className="pointer-events-none relative z-10 mt-auto bg-gradient-to-t from-black/75 via-black/40 to-transparent px-4 pt-10 pb-[calc(env(safe-area-inset-bottom)+1rem)]">
          {story.caption ? (
            <p className="mb-4 text-center text-base leading-snug font-semibold text-balance break-words drop-shadow">
              {story.caption}
            </p>
          ) : null}

          {panel === 'report' ? (
            <div className="bg-background text-foreground pointer-events-auto flex flex-col gap-2 rounded-3xl p-3">
              <h2 className="px-1 text-sm font-bold">{t('reportTitle')}</h2>
              {REPORT_REASONS.map((reason) => (
                <Button
                  key={reason}
                  variant="secondary"
                  disabled={report.isPending}
                  onClick={() => void onReport(reason)}>
                  {tSafety(`reasons.${reason}`)}
                </Button>
              ))}
              <Button variant="secondary" onClick={() => setPanel('none')}>
                {tCommon('cancel')}
              </Button>
            </div>
          ) : panel === 'delete' ? (
            <div className="bg-background text-foreground pointer-events-auto flex flex-col gap-2 rounded-3xl p-3">
              <p className="px-1 text-sm">{t('deleteConfirm')}</p>
              <Button
                variant="danger"
                loading={deleteStory.isPending}
                onClick={() => void onDelete()}>
                {t('delete')}
              </Button>
              <Button variant="secondary" onClick={() => setPanel('none')}>
                {tCommon('cancel')}
              </Button>
            </div>
          ) : panel === 'viewers' && author.isMine ? (
            <StoryViewersPanel storyId={story.id} onClose={() => setPanel('none')} />
          ) : author.isMine ? (
            <div className="pointer-events-auto flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setPanel('viewers')}
                aria-label={
                  viewCount === undefined
                    ? t('viewersHeading')
                    : t('viewersOpen', { count: viewCount })
                }
                className="-ml-2 flex min-h-11 items-center gap-1.5 rounded-full px-2 text-sm font-semibold">
                <Eye aria-hidden className="size-4" />
                {viewCount === undefined ? '–' : t('views', { count: viewCount })}
                <ChevronRight aria-hidden className="size-4 opacity-70" />
              </button>
              <button
                type="button"
                onClick={() => setPanel('delete')}
                className="flex min-h-11 items-center gap-2 rounded-full bg-white/15 px-4 text-sm font-semibold">
                <Trash2 aria-hidden className="size-4" />
                {t('delete')}
              </button>
            </div>
          ) : (
            <div className="pointer-events-auto flex items-center gap-2">
              <button
                type="button"
                onClick={() => void actions.message(author.userId)}
                disabled={actions.isPending(author.userId)}
                className="bg-brand text-on-brand flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full px-4 text-sm font-bold disabled:opacity-60">
                <MessageCircle aria-hidden className="size-4" />
                {t('message')}
              </button>
              <button
                type="button"
                onClick={() => void actions.sendTap(author.userId, 'wave')}
                disabled={actions.isPending(author.userId)}
                aria-label={tDiscovery('tile.wave', { name: author.displayName })}
                className="flex size-11 items-center justify-center rounded-full bg-white/15 text-lg disabled:opacity-60">
                <span aria-hidden>👋</span>
              </button>
              <Link
                href={`/discover/${author.userId}`}
                aria-label={t('openProfile', { name: author.displayName })}
                className="flex size-11 items-center justify-center rounded-full bg-white/15">
                <User aria-hidden className="size-5" />
              </Link>
              <button
                type="button"
                onClick={() => setPanel('report')}
                aria-label={t('report')}
                className="flex size-11 items-center justify-center rounded-full bg-white/15">
                <Flag aria-hidden className="size-5" />
              </button>
            </div>
          )}
        </div>
      </section>

      <button
        type="button"
        onClick={goNext}
        aria-label={t('next')}
        className="hidden size-12 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 md:flex">
        <ChevronRight aria-hidden className="size-6" />
      </button>
      <ActionNotice message={actions.notice} />
    </div>
  );
}
