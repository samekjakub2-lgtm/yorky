'use client';

import { type PointerEvent, type ReactNode, useRef, useState } from 'react';

/** Od koľkých px pohybu rozhodneme, či ide o vodorovné potiahnutie alebo posun zoznamu. */
const SLOP_PX = 8;

/**
 * Riadok, ktorý sa dá dotykom potiahnuť doľava a odkryť tlačidlá (napr. Archivovať / Zmazať).
 * Iba dotyk a pero – myš a klávesnica majú rovnaké akcie inde (menu •••), takže nič nie je
 * dostupné iba gestom. Posun sa nastavuje cez `ref.style` (CSP zakazuje atribút style).
 * Kým sú tlačidlá skryté, sú `inert` – nedajú sa zamerať ani prečítať.
 */
export function SwipeActionsRow({
  children,
  actions,
}: {
  children: ReactNode;
  /** Tlačidlá vpravo pod riadkom (každé aspoň 44 × 44 px). Ťuknutie na ne riadok zavrie. */
  actions: ReactNode;
}) {
  const rowRef = useRef<HTMLDivElement>(null);
  const actionsRef = useRef<HTMLDivElement>(null);
  const gesture = useRef<{
    id: number;
    startX: number;
    startY: number;
    base: number;
    offset: number;
    dragging: boolean;
  } | null>(null);
  const suppressClick = useRef(false);
  const [open, setOpen] = useState(false);

  const width = () => actionsRef.current?.offsetWidth ?? 0;

  const moveTo = (offset: number, animate: boolean) => {
    const el = rowRef.current;
    if (!el) return;
    el.style.transition = animate ? '' : 'none';
    el.style.transform = offset === 0 ? '' : `translateX(${offset}px)`;
  };

  const settle = (nextOpen: boolean) => {
    setOpen(nextOpen);
    moveTo(nextOpen ? -width() : 0, true);
  };

  const close = () => settle(false);

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    suppressClick.current = false;
    if (event.pointerType === 'mouse') return;
    gesture.current = {
      id: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      base: open ? -width() : 0,
      offset: open ? -width() : 0,
      dragging: false,
    };
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const g = gesture.current;
    if (!g || g.id !== event.pointerId) return;
    const dx = event.clientX - g.startX;
    const dy = event.clientY - g.startY;
    if (!g.dragging) {
      if (Math.abs(dy) > SLOP_PX && Math.abs(dy) >= Math.abs(dx)) {
        gesture.current = null; // posun zoznamu – necháme prehliadaču
        return;
      }
      if (Math.abs(dx) <= SLOP_PX) return;
      g.dragging = true;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    g.offset = Math.min(0, Math.max(-width(), g.base + dx));
    moveTo(g.offset, false);
  };

  const onPointerEnd = (event: PointerEvent<HTMLDivElement>) => {
    const g = gesture.current;
    gesture.current = null;
    if (!g || g.id !== event.pointerId || !g.dragging) return;
    suppressClick.current = true;
    settle(g.offset < -width() / 2);
  };

  return (
    <div className="relative overflow-hidden rounded-2xl">
      <div
        ref={actionsRef}
        inert={!open}
        onClick={close}
        className="absolute inset-y-0 right-0 flex items-stretch">
        {actions}
      </div>
      <div
        ref={rowRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onClickCapture={(event) => {
          // Po potiahnutí alebo pri odkrytých tlačidlách ťuknutie riadok iba zavrie.
          if (suppressClick.current || open) {
            event.preventDefault();
            event.stopPropagation();
            suppressClick.current = false;
            if (open) close();
          }
        }}
        className="relative touch-pan-y motion-safe:transition-transform motion-safe:duration-200">
        {children}
      </div>
    </div>
  );
}
