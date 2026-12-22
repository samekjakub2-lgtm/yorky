'use client';

import { useQueryClient } from '@tanstack/react-query';
import { Heart, Lock, MessageCircle, RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';

import { BottomSheet } from '@/components/bottom-sheet';
import { Button } from '@/components/button';
import { EmptyState } from '@/components/empty-state';
import { QuietStreetIllustration } from '@/components/illustrations';
import { useUserId } from '@/features/auth/user-context';
import { useStartConversation } from '@/features/chat/api';
import { useStartChatError } from '@/features/chat/start-chat-error';
import { countActiveFilters } from '@/features/discovery/filters';
import { useUsersWithAlbums } from '@/features/albums/api';
import { useDiscoveryFilters } from '@/features/discovery/filters-context';
import { FiltersSheet } from '@/features/discovery/filters-sheet';
import { LoadFailed, useLocationGate } from '@/features/discovery/location-gate';
import { likesKeys } from '@/features/likes/api';
import { usePremium } from '@/features/premium/use-premium';
import { useMyPhotos } from '@/features/profile/api';
import { signalSent } from '@/features/push/prompt-signal';
import { recordSwipe, resetPasses, rewindLastSwipe } from '@/features/swipe/actions';
import { usePreloadImages, useSwipeDeck, useSwipePhotoUrls } from '@/features/swipe/api';
import { CardDetailSheet } from '@/features/swipe/card-detail-sheet';
import { LocationHint } from '@/features/swipe/location-hint';
import { photosToSign } from '@/features/swipe/deck';
import type { SwipeDirection } from '@/features/swipe/gesture';
import { MatchOverlay } from '@/features/swipe/match-overlay';
import { SwipeCard, type SwipeCardHandle } from '@/features/swipe/swipe-card';
import {
  PRELOAD_AHEAD,
  type SwipeCard as SwipeCardData,
  type SwipeErrorCode,
} from '@/features/swipe/types';

type Match = { card: SwipeCardData };

/** Obrazovka „Karty“ – swipovanie profilov v okolí (bez polohy bez ohľadu na vzdialenosť). */
export function SwipeView() {
  const t = useTranslations('swipe');
  const tDiscovery = useTranslations('discovery');
  const tCommon = useTranslations('common');
  const router = useRouter();
  const queryClient = useQueryClient();
  const location = useLocationGate();
  const { filters, setFilters } = useDiscoveryFilters();
  const activeFilters = countActiveFilters(filters);
  // Bez povolenej polohy sa karty ukazujú aj tak – bez vzdialenosti, podľa aktivity.
  const withoutLocation = location.permission === 'prompt' || location.permission === 'denied';
  const deck = useSwipeDeck(
    withoutLocation || location.ready || location.failed,
    filters,
    withoutLocation ? 'anywhere' : 'nearby',
  );
  const premium = usePremium();
  const myPhotos = useMyPhotos();
  const startChat = useStartConversation();
  const startChatError = useStartChatError();
  const myId = useUserId();

  const [filtersOpen, setFiltersOpen] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [premiumOpen, setPremiumOpen] = useState(false);
  const [match, setMatch] = useState<Match | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const [rewinding, setRewinding] = useState(false);
  const [resetting, setResetting] = useState(false);
  const topRef = useRef<SwipeCardHandle>(null);

  const cards = deck.cards;
  // Odznak zámku pre vrchné karty (iba áno/nie, RPC users_with_albums).
  const withAlbums = useUsersWithAlbums(cards.slice(0, 5).map((card) => card.id));
  const top = cards[0];
  const myPhotoPath = myPhotos.data?.[0]?.storage_path;
  const urls = useSwipePhotoUrls([
    ...photosToSign(cards, PRELOAD_AHEAD),
    ...(myPhotoPath ? [myPhotoPath] : []),
  ]);
  usePreloadImages([
    ...(top?.photo_paths ?? []).map((path) => urls.get(path)),
    ...cards
      .slice(1, 1 + PRELOAD_AHEAD)
      .map((c) => (c.photo_paths[0] ? urls.get(c.photo_paths[0]) : undefined)),
  ]);

  // Hlásenie sa po chvíli skryje.
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 3500);
    return () => clearTimeout(timer);
  }, [notice]);

  // Na tejto obrazovke sa nič neposúva ani neobnovuje potiahnutím.
  useEffect(() => {
    const root = document.documentElement;
    const previous = root.style.overscrollBehavior;
    root.style.overscrollBehavior = 'none';
    return () => {
      root.style.overscrollBehavior = previous;
    };
  }, []);

  const errorText = (code: SwipeErrorCode) =>
    code === 'rate_limited' ? tCommon('errors.rateLimited') : tCommon('errors.generic');

  /** Karta odletela: odober ju hneď (optimisticky) a zápis nechaj bežať v pozadí. */
  const onSwiped = (card: SwipeCardData, direction: SwipeDirection) => {
    deck.pop(card.id);
    setAnnouncement(
      direction === 'like'
        ? t('announceLike', { name: card.display_name })
        : t('announcePass', { name: card.display_name }),
    );
    void recordSwipe({ targetId: card.id, direction }).then((result) => {
      if (!result.ok) {
        deck.pushTop(card);
        setNotice(errorText(result.error));
        return;
      }
      if (direction === 'like') {
        void queryClient.invalidateQueries({ queryKey: likesKeys.all });
        if (result.data.isMatch) setMatch({ card });
        else signalSent();
      }
    });
  };

  const swipe = (direction: SwipeDirection) => topRef.current?.swipe(direction);

  const onRewind = async () => {
    if (premium.data !== true) {
      setPremiumOpen(true);
      return;
    }
    setRewinding(true);
    const result = await rewindLastSwipe();
    setRewinding(false);
    if (!result.ok) {
      if (result.error === 'premium_required') setPremiumOpen(true);
      else if (result.error === 'nothing_to_rewind') setNotice(t('nothingToRewind'));
      else setNotice(errorText(result.error));
      return;
    }
    if (result.data) deck.pushTop(result.data);
    else setNotice(t('rewindUnavailable'));
  };

  const onResetPasses = async () => {
    setResetting(true);
    const result = await resetPasses();
    setResetting(false);
    if (!result.ok) {
      setNotice(errorText(result.error));
      return;
    }
    deck.restart();
  };

  const openChat = async (userId: string) => {
    try {
      const conversationId = await startChat.mutateAsync(userId);
      router.push(`/chat/${conversationId}`);
    } catch (e) {
      setNotice(startChatError(e, tCommon('errors.generic')));
    }
  };

  // Klávesnica na desktope: ← preskočiť, → páči sa mi, ↑ detail.
  const overlayOpen = detailOpen || filtersOpen || premiumOpen || match !== null;
  useEffect(() => {
    if (overlayOpen || !top) return;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
      ) {
        return;
      }
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key === 'ArrowLeft') topRef.current?.swipe('pass');
      else if (event.key === 'ArrowRight') topRef.current?.swipe('like');
      else if (event.key === 'ArrowUp') setDetailOpen(true);
      else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [overlayOpen, top]);

  const isPremium = premium.data === true;
  const showEmpty = cards.length === 0 && deck.exhausted;
  const roundButton =
    'flex shrink-0 items-center justify-center rounded-full shadow-lg transition-transform active:scale-90 disabled:opacity-40';

  return (
    <section className="flex h-[calc(100dvh-var(--bottom-nav)-env(safe-area-inset-top)-env(safe-area-inset-bottom))] flex-col gap-3 pt-2 pb-3 md:mx-auto md:h-[calc(100dvh-2rem)] md:max-h-[60rem] md:max-w-md md:pt-6">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold tracking-tight">{t('title')}</h1>
        <button
          type="button"
          onClick={() => setFiltersOpen(true)}
          aria-label={
            activeFilters > 0
              ? tDiscovery('filters.openActive', { count: activeFilters })
              : tDiscovery('filters.open')
          }
          className={`relative flex size-11 shrink-0 items-center justify-center rounded-full ${
            activeFilters > 0 ? 'bg-accent-soft text-accent' : 'bg-surface'
          }`}>
          <SlidersHorizontal aria-hidden className="size-5" />
          {activeFilters > 0 ? (
            <span
              aria-hidden
              className="bg-brand text-on-brand absolute -top-0.5 -right-0.5 flex size-5 items-center justify-center rounded-full text-[0.7rem] font-bold">
              {activeFilters}
            </span>
          ) : null}
        </button>
      </header>

      {withoutLocation ? (
        <LocationHint
          denied={location.permission === 'denied'}
          loading={location.isSyncing}
          onAllow={location.allowLocation}
        />
      ) : null}

      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>
      <p className="sr-only">{t('keyboardHint')}</p>

      <div className="relative min-h-0 flex-1">
        {showEmpty ? (
          <div className="flex h-full flex-col justify-center">
            <EmptyState
              illustration={<QuietStreetIllustration />}
              title={withoutLocation ? t('empty.titleAnywhere') : t('empty.title')}
              body={t('empty.body')}
              action={
                <div className="flex flex-col gap-2">
                  <Button loading={resetting} onClick={() => void onResetPasses()}>
                    {t('empty.showPassed')}
                  </Button>
                  <Button variant="secondary" onClick={() => setFiltersOpen(true)}>
                    {t('empty.editFilters')}
                  </Button>
                </div>
              }
            />
          </div>
        ) : cards.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 rounded-3xl bg-white/5">
            {location.failed ? (
              <LoadFailed message={tDiscovery('location.failed')} onRetry={location.retry} />
            ) : deck.error ? (
              <LoadFailed message={tCommon('errors.generic')} onRetry={deck.retry} />
            ) : (
              <p className="text-muted">{tCommon('loading')}</p>
            )}
          </div>
        ) : (
          // Vrchná karta posledná v DOM, aby bola navrchu; renderujeme iba dve.
          cards
            .slice(0, 2)
            .reverse()
            .map((card) => (
              <SwipeCard
                key={card.id}
                ref={card.id === top?.id ? topRef : undefined}
                card={card}
                photoUrls={urls}
                isTop={card.id === top?.id}
                hasAlbum={withAlbums.data?.has(card.id) === true}
                showDistance={!withoutLocation}
                onSwiped={(direction) => onSwiped(card, direction)}
                onOpenDetail={() => setDetailOpen(true)}
              />
            ))
        )}

        {notice ? (
          <p
            role="status"
            className="absolute inset-x-4 top-4 z-20 rounded-2xl bg-black/80 px-4 py-3 text-center text-sm font-semibold text-white backdrop-blur">
            {notice}
          </p>
        ) : null}
      </div>

      <div className="flex items-center justify-center gap-4">
        <button
          type="button"
          onClick={() => void onRewind()}
          disabled={rewinding}
          aria-label={isPremium ? t('rewind') : t('rewindLocked')}
          className={`${roundButton} bg-surface relative size-12 text-amber-400`}>
          <RotateCcw aria-hidden className="size-5" strokeWidth={2.6} />
          {isPremium ? null : (
            <span className="bg-brand text-on-brand absolute -top-1 -right-1 flex size-5 items-center justify-center rounded-full">
              <Lock aria-hidden className="size-3" strokeWidth={3} />
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => swipe('pass')}
          disabled={!top}
          aria-label={t('pass')}
          className={`${roundButton} bg-surface size-16 text-rose-500`}>
          <X aria-hidden className="size-8" strokeWidth={3} />
        </button>
        <button
          type="button"
          onClick={() => swipe('like')}
          disabled={!top}
          aria-label={t('like')}
          className={`${roundButton} bg-brand text-on-brand size-16`}>
          <Heart aria-hidden className="size-8 fill-white" strokeWidth={2.4} />
        </button>
        <button
          type="button"
          onClick={() => top && void openChat(top.id)}
          disabled={!top || startChat.isPending}
          aria-label={t('message')}
          className={`${roundButton} bg-surface text-accent size-12`}>
          <MessageCircle aria-hidden className="size-5" strokeWidth={2.6} />
        </button>
      </div>

      {/* Nápoveda iba pre myš/touchpad; čítačky obrazovky majú vlastnú (keyboardHint). */}
      {top ? (
        <p aria-hidden className="text-muted hidden text-center text-xs pointer-fine:block">
          {t('desktopHint')}
        </p>
      ) : null}

      <FiltersSheet
        open={filtersOpen}
        value={filters}
        onClose={() => setFiltersOpen(false)}
        onApply={(next) => {
          setFilters(next);
          setFiltersOpen(false);
        }}
      />

      {detailOpen && top ? (
        <CardDetailSheet
          key={top.id}
          userId={top.id}
          name={top.display_name}
          onClose={() => setDetailOpen(false)}
          onRemoved={(message) => {
            setDetailOpen(false);
            deck.pop(top.id);
            if (message) setNotice(message);
          }}
        />
      ) : null}

      <BottomSheet
        open={premiumOpen}
        title={t('premium.title')}
        closeLabel={tCommon('close')}
        onClose={() => setPremiumOpen(false)}
        footer={<Button onClick={() => setPremiumOpen(false)}>{t('premium.ok')}</Button>}>
        <p className="text-muted">{t('premium.body')}</p>
      </BottomSheet>

      {match ? (
        <MatchOverlay
          me={{
            id: myId,
            name: '',
            photoUrl: myPhotoPath ? urls.get(myPhotoPath) : undefined,
          }}
          them={{
            id: match.card.id,
            name: match.card.display_name,
            photoUrl: match.card.photo_paths[0] ? urls.get(match.card.photo_paths[0]) : undefined,
          }}
          messaging={startChat.isPending}
          onMessage={() => void openChat(match.card.id)}
          onContinue={() => {
            setMatch(null);
            signalSent();
          }}
        />
      ) : null}
    </section>
  );
}
