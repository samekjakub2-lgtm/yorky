'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { REQUEST_TIMEOUT_MS } from '@/features/discovery/api';
import { type DiscoveryFilters, toDiscoverArgs } from '@/features/discovery/filters';
import { getSignedPhotoUrls } from '@/features/profile/api';
import { DECK_BATCH, DECK_REFILL_AT, type SwipeCard } from '@/features/swipe/types';
import { createClient } from '@/lib/supabase/client';
import { withTimeout } from '@/lib/with-timeout';

type DeckState = {
  /** Filtre + číslo resetu, pre ktoré stav platí; iný kľúč = prázdny balíček. */
  key: string;
  cards: SwipeCard[];
  /** Server už nemá ďalšie karty (pri týchto filtroch). */
  exhausted: boolean;
  error: boolean;
};

const emptyDeck = (key: string): DeckState => ({
  key,
  cards: [],
  exhausted: false,
  error: false,
});

/** `nearby` = s polohou (do 100 km podľa pásma), `anywhere` = bez polohy (podľa aktivity). */
export type DeckScope = 'nearby' | 'anywhere';

/**
 * Balíček kariet (RPC get_swipe_deck). Keď ostanú ≤ 4 karty, v pozadí dočíta ďalšiu dávku;
 * `p_exclude` = karty, ktoré už klient drží, plus nedávno odswipované (zápis ešte môže bežať),
 * takže sa nič nezobrazí dvakrát. Filtre vyhodnocuje server; pri ich zmene sa balíček načíta znova.
 */
export function useSwipeDeck(enabled: boolean, filters: DiscoveryFilters, scope: DeckScope) {
  const [resets, setResets] = useState(0);
  const filtersJson = JSON.stringify(filters);
  // Po povolení polohy sa balíček načíta znova (zoradený podľa vzdialenosti).
  const key = `${scope}#${filtersJson}#${resets}`;
  const [stored, setState] = useState<DeckState>(() => emptyDeck(key));
  const recentlySwiped = useRef<string[]>([]);
  const inFlight = useRef<string | null>(null);
  // Stav pre staré filtre sa ignoruje – nový kľúč začína prázdnym balíčkom.
  const state = stored.key === key ? stored : emptyDeck(key);

  /** Úprava stavu iba pre daný kľúč (výsledky pre staré filtre sa zahodia). */
  const update = useCallback((forKey: string, change: (s: DeckState) => DeckState) => {
    setState((previous) => {
      const base = previous.key === forKey ? previous : emptyDeck(forKey);
      return change(base);
    });
  }, []);

  const { cards, exhausted, error } = state;
  useEffect(() => {
    if (!enabled || exhausted || error || inFlight.current === key) return;
    if (cards.length > DECK_REFILL_AT) return;
    inFlight.current = key;
    const forKey = key;
    const exclude = [...cards.map((c) => c.id), ...recentlySwiped.current].slice(-40);
    // Časový limit + catch: bez nich zaseknutá požiadavka nechala `inFlight` nastavené
    // a obrazovka ostala navždy na „Načítavam…“.
    void withTimeout(
      createClient().rpc('get_swipe_deck', {
        p_limit: DECK_BATCH,
        ...(exclude.length > 0 ? { p_exclude: exclude } : {}),
        ...toDiscoverArgs(JSON.parse(filtersJson) as DiscoveryFilters),
      }),
      REQUEST_TIMEOUT_MS,
    )
      .catch(() => ({ data: null, error: new Error('request_failed') }))
      .then(({ data, error: rpcError }) => {
        if (inFlight.current === forKey) inFlight.current = null;
        update(forKey, (s) => {
          if (rpcError) return { ...s, error: true };
          const known = new Set([...s.cards.map((c) => c.id), ...recentlySwiped.current]);
          const rows = data ?? [];
          return {
            ...s,
            cards: [...s.cards, ...rows.filter((card) => !known.has(card.id))],
            exhausted: rows.length < DECK_BATCH,
            error: false,
          };
        });
      });
  }, [enabled, key, filtersJson, cards, exhausted, error, update]);

  /** Odoberie kartu (po swipe, bloku alebo nahlásení). */
  const pop = useCallback(
    (id: string) => {
      recentlySwiped.current = [...recentlySwiped.current, id].slice(-20);
      update(key, (s) => ({ ...s, cards: s.cards.filter((c) => c.id !== id) }));
    },
    [key, update],
  );

  /** Vráti kartu na vrch (rewind alebo chyba pri zápise). */
  const pushTop = useCallback(
    (card: SwipeCard) => {
      recentlySwiped.current = recentlySwiped.current.filter((id) => id !== card.id);
      update(key, (s) => ({ ...s, cards: [card, ...s.cards.filter((c) => c.id !== card.id)] }));
    },
    [key, update],
  );

  /** Nový balíček od začiatku (po „Zobraziť preskočené profily znova“). */
  const restart = useCallback(() => {
    recentlySwiped.current = [];
    setResets((n) => n + 1);
  }, []);

  const retry = useCallback(() => update(key, (s) => ({ ...s, error: false })), [key, update]);

  return { cards, exhausted, error, pop, pushTop, restart, retry };
}

/** Podpísané URL sú platné 600 s; po 8 minútach ich radšej vyžiadame znova. */
const URL_MAX_AGE_MS = 8 * 60_000;

/**
 * Cache podpísaných URL pre karty. Na rozdiel od useSignedPhotoUrls si pamätá už podpísané
 * cesty, takže po swipe sa URL nemenia a fotky neprebliknú. Iba v pamäti – nikdy v SW.
 */
export function useSwipePhotoUrls(paths: readonly string[]) {
  const [urls, setUrls] = useState<ReadonlyMap<string, string>>(new Map());
  const signedAt = useRef(new Map<string, number>());
  const pending = useRef(new Set<string>());
  const key = [...new Set(paths)].sort().join('|');

  useEffect(() => {
    const now = Date.now();
    const missing = key
      .split('|')
      .filter(Boolean)
      .filter(
        (path) =>
          !pending.current.has(path) && now - (signedAt.current.get(path) ?? 0) > URL_MAX_AGE_MS,
      );
    if (missing.length === 0) return;
    missing.forEach((path) => pending.current.add(path));
    void getSignedPhotoUrls(missing)
      .then((signed) => {
        const at = Date.now();
        setUrls((previous) => {
          const next = new Map(previous);
          for (const item of signed) {
            if (item.path && item.signedUrl) {
              next.set(item.path, item.signedUrl);
              signedAt.current.set(item.path, at);
            }
          }
          return next;
        });
      })
      .catch(() => undefined)
      .finally(() => missing.forEach((path) => pending.current.delete(path)));
  }, [key]);

  return urls;
}

/** Prednačíta a dekóduje obrázky, aby medzi swipmi nič neprebliklo. */
export function usePreloadImages(urls: readonly (string | undefined)[]) {
  const key = urls.filter(Boolean).join('|');
  const list = useMemo(() => key.split('|').filter(Boolean), [key]);
  useEffect(() => {
    for (const src of list) {
      const img = new Image();
      img.referrerPolicy = 'no-referrer';
      img.decoding = 'async';
      img.src = src;
      void img.decode().catch(() => undefined);
    }
  }, [list]);
}
