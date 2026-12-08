'use client';

import { type PointerEvent, useEffect, useRef, useState } from 'react';

import { isSameOrder, moveTo } from '@/features/profile/photo-order';

/** Podržanie prstom, po ktorom sa fotka „zdvihne“ a dá sa ťahať (kratšie = ťuk alebo scroll). */
const LONG_PRESS_MS = 280;
/** Pohyb do tejto vzdialenosti (px) ešte nie je ťah ani scroll. */
const SLOP_PX = 8;

type Press = {
  id: string;
  pointerId: number;
  x: number;
  y: number;
  mouse: boolean;
  timer: number | null;
};

/**
 * Zmena poradia fotiek ťahaním. Na dotyku: podrž fotku a potiahni ju na nové miesto (krátky
 * pohyb bez podržania ostáva scrollom stránky); myšou stačí rovno ťahať. Počas ťahania sa
 * poradie prekresľuje naživo, po pustení sa zavolá `onCommit` s novým poradím (iba ak sa zmenilo).
 *
 * Bez knižníc a bez atribútu `style` (CSP) – cieľ sa hľadá cez `elementFromPoint`
 * a dlaždice musia mať `data-photo-id`; handlery idú na zoznam (`listProps`).
 */
export function useDragReorder(ids: readonly string[], onCommit: (next: string[]) => void) {
  const [order, setOrder] = useState<string[] | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const press = useRef<Press | null>(null);
  const orderRef = useRef<string[] | null>(null);
  const suppressClick = useRef(false);
  const containerRef = useRef<HTMLUListElement>(null);
  const active = draggingId !== null;

  // Počas ťahania nesmie prehliadač scrollovať – touchmove musí byť non-passive (React ho
  // registruje ako passive), preto natívny listener.
  useEffect(() => {
    const el = containerRef.current;
    if (!el || !active) return;
    const block = (event: TouchEvent) => event.preventDefault();
    el.addEventListener('touchmove', block, { passive: false });
    return () => el.removeEventListener('touchmove', block);
  }, [active]);

  useEffect(
    () => () => {
      if (press.current?.timer) window.clearTimeout(press.current.timer);
    },
    [],
  );

  const reset = () => {
    if (press.current?.timer) window.clearTimeout(press.current.timer);
    press.current = null;
    orderRef.current = null;
    setOrder(null);
    setDraggingId(null);
  };

  const activate = (id: string) => {
    const start = [...ids];
    orderRef.current = start;
    setOrder(start);
    setDraggingId(id);
  };

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    const id = (event.target as Element).closest<HTMLElement>('[data-photo-id]')?.dataset.photoId;
    if (!id || event.button !== 0 || ids.length < 2) return;
    const mouse = event.pointerType === 'mouse';
    const state: Press = {
      id,
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      mouse,
      timer: null,
    };
    if (!mouse) {
      state.timer = window.setTimeout(() => {
        if (press.current === state) {
          state.timer = null;
          activate(id);
        }
      }, LONG_PRESS_MS);
    }
    press.current = state;
  };

  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    const p = press.current;
    if (!p || p.pointerId !== event.pointerId) return;
    const moved = Math.hypot(event.clientX - p.x, event.clientY - p.y) > SLOP_PX;

    if (!orderRef.current) {
      if (!moved) return;
      if (p.mouse) {
        event.currentTarget.setPointerCapture(event.pointerId); // myš môže opustiť mriežku
        activate(p.id);
      } else {
        reset(); // prst sa pohol skôr, než fotka „zdvihla“ – je to scroll
      }
      return;
    }

    event.preventDefault();
    const target = document
      .elementFromPoint(event.clientX, event.clientY)
      ?.closest<HTMLElement>('[data-photo-id]');
    const targetId = target?.dataset.photoId;
    const current = orderRef.current;
    if (!targetId || targetId === p.id || !current.includes(targetId)) return;
    const next = moveTo(current, p.id, current.indexOf(targetId));
    orderRef.current = next;
    setOrder(next);
  };

  const onPointerUp = (event: PointerEvent<HTMLElement>) => {
    const p = press.current;
    if (!p || p.pointerId !== event.pointerId) return;
    const next = orderRef.current;
    if (next) {
      // Po pustení príde ešte click – neotváraj panel. Ak click nepríde, poistka ho zruší.
      suppressClick.current = true;
      window.setTimeout(() => (suppressClick.current = false), 400);
      if (!isSameOrder(next, ids)) onCommit(next);
    }
    reset();
  };

  return {
    /** Poradie na vykreslenie (počas ťahania živé, inak to zo servera). */
    order: order ?? ids,
    draggingId,
    /** Handlery pre zoznam (delegované – dlaždice nesú iba `data-photo-id`). */
    listProps: {
      ref: containerRef,
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel: reset,
      onContextMenu: (event: { target: EventTarget; preventDefault: () => void }) => {
        if ((event.target as Element).closest('[data-photo-id]')) event.preventDefault();
      },
      onClickCapture: (event: { preventDefault: () => void; stopPropagation: () => void }) => {
        if (!suppressClick.current) return;
        suppressClick.current = false;
        event.preventDefault();
        event.stopPropagation();
      },
    },
  };
}
