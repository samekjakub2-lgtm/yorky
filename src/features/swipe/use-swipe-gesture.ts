'use client';

import { type PointerEvent, useCallback, useEffect, useRef } from 'react';

import {
  flyOutX,
  isHorizontalDrag,
  isTap,
  labelOpacity,
  MAX_ROTATION_DEG,
  releaseDecision,
  rotationFor,
  type SwipeDirection,
} from '@/features/swipe/gesture';

const SPRING = 'transform 380ms cubic-bezier(0.175, 0.885, 0.32, 1.275)';
const FLY_MS = 280;

type Options = {
  /** Karta odletela – až teraz sa zapíše swipe. */
  onSwiped: (direction: SwipeDirection) => void;
  /** Ťuknutie bez ťahu (x/šírka v rámci karty, cieľový element). */
  onTap: (x: number, width: number, target: EventTarget | null) => void;
  disabled?: boolean;
};

function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Ťahanie karty prstom aj myšou (Pointer Events). Transformácia sa zapisuje priamo do štýlu
 * cez requestAnimationFrame mimo React renderu – na kompozitore to beží v 60 fps.
 * Karta má `touch-action: none`, takže ťah nekoliduje so scrollovaním stránky.
 */
export function useSwipeGesture({ onSwiped, onTap, disabled = false }: Options) {
  const cardRef = useRef<HTMLDivElement>(null);
  const likeLabelRef = useRef<HTMLDivElement>(null);
  const passLabelRef = useRef<HTMLDivElement>(null);
  const drag = useRef({
    pointerId: -1,
    startX: 0,
    startY: 0,
    dx: 0,
    dy: 0,
    dragging: false,
    lastX: 0,
    lastT: 0,
    velocity: 0,
  });
  const frame = useRef(0);
  const animating = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current);
      clearTimeout(timer.current);
    },
    [],
  );

  const paint = useCallback((dx: number, dy: number, transition: string) => {
    const card = cardRef.current;
    if (!card) return;
    const width = card.offsetWidth;
    const rotate = prefersReducedMotion() ? 0 : rotationFor(dx, width);
    card.style.transition = transition;
    card.style.transform = `translate3d(${dx}px, ${dy}px, 0) rotate(${rotate}deg)`;
    const opacity = labelOpacity(dx, width);
    if (likeLabelRef.current) likeLabelRef.current.style.opacity = String(opacity.like);
    if (passLabelRef.current) passLabelRef.current.style.opacity = String(opacity.pass);
  }, []);

  /** Odlet karty – z gesta aj z tlačidiel/klávesnice. */
  const flyOut = useCallback(
    (direction: SwipeDirection, fromY = 0) => {
      const card = cardRef.current;
      if (!card || animating.current) return;
      animating.current = true;
      const reduced = prefersReducedMotion();
      const duration = reduced ? 120 : FLY_MS;
      const x = flyOutX(direction, window.innerWidth);
      const rotate = reduced ? 0 : direction === 'like' ? MAX_ROTATION_DEG : -MAX_ROTATION_DEG;
      card.style.transition = `transform ${duration}ms ease-out, opacity ${duration}ms ease-out`;
      card.style.transform = `translate3d(${x}px, ${fromY}px, 0) rotate(${rotate}deg)`;
      if (reduced) card.style.opacity = '0';
      const label = direction === 'like' ? likeLabelRef.current : passLabelRef.current;
      if (label) label.style.opacity = '1';
      timer.current = setTimeout(() => onSwiped(direction), duration);
    },
    [onSwiped],
  );

  const springBack = useCallback(() => {
    paint(0, 0, prefersReducedMotion() ? 'transform 150ms ease-out' : SPRING);
  }, [paint]);

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (disabled || animating.current || !event.isPrimary) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const d = drag.current;
    d.pointerId = event.pointerId;
    d.startX = event.clientX;
    d.startY = event.clientY;
    d.dx = 0;
    d.dy = 0;
    d.dragging = false;
    d.lastX = event.clientX;
    d.lastT = event.timeStamp;
    d.velocity = 0;
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (event.pointerId !== d.pointerId) return;
    d.dx = event.clientX - d.startX;
    d.dy = event.clientY - d.startY;
    if (!d.dragging) {
      if (!isHorizontalDrag(d.dx, d.dy)) return;
      d.dragging = true;
      // Zachytenie až pri ťahu – ťuknutia (tlačidlá na karte) tak ostávajú bežnými klikmi.
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    const dt = event.timeStamp - d.lastT;
    if (dt > 0) d.velocity = (event.clientX - d.lastX) / dt;
    d.lastX = event.clientX;
    d.lastT = event.timeStamp;
    cancelAnimationFrame(frame.current);
    const { dx, dy } = d;
    frame.current = requestAnimationFrame(() => paint(dx, dy * 0.25, 'none'));
  };

  const finish = (event: PointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const d = drag.current;
    if (event.pointerId !== d.pointerId) return;
    d.pointerId = -1;
    cancelAnimationFrame(frame.current);
    const card = cardRef.current;
    if (!card) return;
    if (!d.dragging) {
      if (!cancelled && isTap(d.dx, d.dy)) {
        const rect = card.getBoundingClientRect();
        onTap(event.clientX - rect.left, rect.width, event.target);
      }
      return;
    }
    // Posledný pohyb starší ako 100 ms = prst sa zastavil, žiadne švihnutie.
    const velocity = event.timeStamp - d.lastT > 100 ? 0 : d.velocity;
    const decision = cancelled ? null : releaseDecision(d.dx, velocity, card.offsetWidth);
    if (decision) flyOut(decision, d.dy * 0.25);
    else springBack();
  };

  return {
    cardRef,
    likeLabelRef,
    passLabelRef,
    flyOut,
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: (event: PointerEvent<HTMLDivElement>) => finish(event, false),
      onPointerCancel: (event: PointerEvent<HTMLDivElement>) => finish(event, true),
    },
  };
}
