'use client';

import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { type PointerEvent, useCallback, useEffect, useRef, useState } from 'react';

import {
  clampOffset,
  distance,
  fitContain,
  IDENTITY,
  isDoubleTap,
  midpoint,
  type Point,
  type Size,
  swipeResult,
  toggleZoom,
  zoomAt,
  type ZoomState,
} from '@/lib/gestures/zoom-math';

export type LightboxPhoto = { src: string | undefined; alt: string };

type Gesture =
  | { kind: 'none' }
  | { kind: 'drag'; start: Point; at: number; state: ZoomState }
  | { kind: 'pinch'; distance: number; mid: Point; state: ZoomState };

/** Pohyb do tejto vzdialenosti (px) je ešte ťuk, nie ťah. */
const TAP_SLOP = 10;
const HISTORY_KEY = 'yorkyLightbox';

/**
 * Plnoobrazovkové zväčšenie fotiek: prepínanie šípkami (aj klávesnicou) a swipom, dvojitý ťuk
 * / dvojklik = 2×, štipnutie 1–4×, koliesko myši, posúvanie pri zoome; zatvorenie cez X, Escape,
 * potiahnutie nadol alebo systémové Späť (vlastný záznam v histórii).
 *
 * Natívny `<dialog>` (showModal) – je nad všetkým, aj nad otvoreným spodným panelom, a rieši
 * zameranie. Transformácie sa zapisujú cez `ref.style` (CSP zakazuje atribút style), bez
 * externých knižníc. Fotky sú tie isté podpísané URL ako v detaile; nič sa necachuje.
 */
export function PhotoLightbox({
  photos,
  index,
  onIndexChange,
  onClose,
}: {
  photos: readonly LightboxPhoto[];
  index: number;
  onIndexChange: (index: number) => void;
  onClose: () => void;
}) {
  const t = useTranslations('lightbox');
  const dialogRef = useRef<HTMLDialogElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const zoom = useRef<ZoomState>(IDENTITY);
  const drag = useRef<Point>({ x: 0, y: 0 });
  const natural = useRef<Size>({ width: 0, height: 0 });
  const pointers = useRef(new Map<number, Point>());
  const gesture = useRef<Gesture>({ kind: 'none' });
  const lastTap = useRef<{ at: number; point: Point } | null>(null);
  const closing = useRef(false);
  const [zoomed, setZoomed] = useState(false);
  const count = photos.length;
  const current = photos[index];

  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const stageSize = (): Size => {
    const el = stageRef.current;
    return { width: el?.clientWidth ?? 0, height: el?.clientHeight ?? 0 };
  };
  const contentSize = (): Size => fitContain(natural.current, stageSize());

  /** Bod obrazovky → súradnice od stredu plochy. */
  const toStage = (clientX: number, clientY: number): Point => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return { x: clientX - rect.left - rect.width / 2, y: clientY - rect.top - rect.height / 2 };
  };

  const render = useCallback((animate: boolean) => {
    const img = imgRef.current;
    const stage = stageRef.current;
    if (!img || !stage) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    img.style.transition = animate && !reduced ? 'transform 200ms ease-out' : 'none';
    const { scale, x, y } = zoom.current;
    img.style.transform = `translate3d(${x + drag.current.x}px, ${y + drag.current.y}px, 0) scale(${scale})`;
    // Potiahnutie nadol (zatváranie) pozadie postupne zosvetlí.
    const fade = Math.min(Math.max(drag.current.y, 0) / 400, 0.6);
    stage.style.opacity = String(1 - fade);
    setZoomed(scale > 1);
  }, []);

  const reset = useCallback(() => {
    zoom.current = IDENTITY;
    drag.current = { x: 0, y: 0 };
    gesture.current = { kind: 'none' };
    render(false);
  }, [render]);

  /** Zatvorenie: ak je náš záznam v histórii, zmaž ho (Späť) – zatvorí sa v popstate. */
  const requestClose = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    if (window.history.state?.[HISTORY_KEY]) window.history.back();
    else onCloseRef.current();
  }, []);

  // Otvorenie: modálny dialóg, zámok scrollu stránky a záznam v histórii pre tlačidlo Späť.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    closing.current = false;
    if (!dialog.open) dialog.showModal();
    const root = document.documentElement;
    const previousOverflow = root.style.overflow;
    root.style.overflow = 'hidden';
    // Vývojový StrictMode spustí efekt dvakrát – záznam v histórii iba raz.
    if (!window.history.state?.[HISTORY_KEY]) {
      window.history.pushState({ [HISTORY_KEY]: true }, '');
    }
    const onPopState = () => {
      closing.current = true;
      onCloseRef.current();
    };
    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('popstate', onPopState);
      root.style.overflow = previousOverflow;
      if (dialog.open) dialog.close();
    };
  }, []);

  // Iná fotka → späť na 1×; susedné fotky sa načítajú vopred.
  useEffect(() => {
    reset();
    for (const neighbour of [photos[index - 1], photos[index + 1]]) {
      if (!neighbour?.src) continue;
      const img = new Image();
      img.referrerPolicy = 'no-referrer';
      img.src = neighbour.src;
    }
  }, [index, photos, reset]);

  // Koliesko myši / štipnutie na touchpade (ctrl+koliesko) – potrebuje passive: false.
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const factor = Math.exp(-event.deltaY * (event.ctrlKey ? 0.01 : 0.002));
      zoom.current = zoomAt(
        zoom.current,
        zoom.current.scale * factor,
        toStage(event.clientX, event.clientY),
        contentSize(),
        stageSize(),
      );
      render(false);
    };
    stage.addEventListener('wheel', onWheel, { passive: false });
    return () => stage.removeEventListener('wheel', onWheel);
    // toStage/contentSize/stageSize čítajú iba refy.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [render]);

  const go = useCallback(
    (step: 1 | -1) => {
      const next = index + step;
      if (next >= 0 && next < count) onIndexChange(next);
    },
    [count, index, onIndexChange],
  );

  const startGesture = () => {
    const points = [...pointers.current.values()];
    if (points.length >= 2) {
      gesture.current = {
        kind: 'pinch',
        distance: Math.max(distance(points[0], points[1]), 1),
        mid: midpoint(points[0], points[1]),
        state: zoom.current,
      };
    } else if (points.length === 1) {
      gesture.current = {
        kind: 'drag',
        start: points[0],
        at: performance.now(),
        state: zoom.current,
      };
    } else {
      gesture.current = { kind: 'none' };
    }
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, toStage(event.clientX, event.clientY));
    startGesture();
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(event.pointerId)) return;
    pointers.current.set(event.pointerId, toStage(event.clientX, event.clientY));
    const g = gesture.current;
    const points = [...pointers.current.values()];
    if (g.kind === 'pinch' && points.length >= 2) {
      const mid = midpoint(points[0], points[1]);
      const scaled = zoomAt(
        g.state,
        (g.state.scale * distance(points[0], points[1])) / g.distance,
        g.mid,
        contentSize(),
        stageSize(),
      );
      zoom.current = clampOffset(
        { ...scaled, x: scaled.x + mid.x - g.mid.x, y: scaled.y + mid.y - g.mid.y },
        contentSize(),
        stageSize(),
      );
      render(false);
    } else if (g.kind === 'drag') {
      const dx = points[0].x - g.start.x;
      const dy = points[0].y - g.start.y;
      if (g.state.scale > 1) {
        zoom.current = clampOffset(
          { scale: g.state.scale, x: g.state.x + dx, y: g.state.y + dy },
          contentSize(),
          stageSize(),
        );
      } else {
        // Pri 1× vodorovne = listovanie, nadol = zatváranie (nahor nič).
        drag.current =
          Math.abs(dx) >= Math.abs(dy) ? { x: dx, y: 0 } : { x: 0, y: Math.max(dy, 0) };
      }
      render(false);
    }
  };

  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    const point = pointers.current.get(event.pointerId);
    if (!point) return;
    pointers.current.delete(event.pointerId);
    const g = gesture.current;

    if (g.kind === 'drag' && pointers.current.size === 0) {
      const delta = { x: point.x - g.start.x, y: point.y - g.start.y };
      const now = performance.now();
      if (Math.hypot(delta.x, delta.y) < TAP_SLOP) {
        // Ťuk: druhý rýchly ťuk na to isté miesto prepne 1× ↔ 2×.
        if (isDoubleTap(lastTap.current, now, point)) {
          lastTap.current = null;
          zoom.current = toggleZoom(zoom.current, point, contentSize(), stageSize());
          render(true);
        } else {
          lastTap.current = { at: now, point };
        }
      } else if (g.state.scale === 1) {
        const result = swipeResult(delta, now - g.at, stageSize().width, index, count);
        drag.current = { x: 0, y: 0 };
        if (result === 'close') {
          requestClose();
          return;
        }
        if (result === 'next') go(1);
        else if (result === 'prev') go(-1);
        else render(true);
      }
    } else if (g.kind === 'pinch' && zoom.current.scale <= 1) {
      zoom.current = IDENTITY;
      render(true);
    }
    // Zostal jeden prst po štipnutí → pokračuj posúvaním od aktuálneho stavu.
    startGesture();
  };

  const onPointerCancel = (event: PointerEvent<HTMLDivElement>) => {
    pointers.current.delete(event.pointerId);
    drag.current = { x: 0, y: 0 };
    render(true);
    startGesture();
  };

  return (
    <dialog
      ref={dialogRef}
      aria-label={t('title')}
      aria-roledescription={t('roleDescription')}
      onCancel={(event) => {
        // Escape (aj Android Späť cez close watcher) → zatvor cez históriu.
        event.preventDefault();
        requestClose();
      }}
      onClose={(event) => {
        // Prehliadač dialóg zatvoril sám (napr. Android Späť). Udalosť z odpojenia vo vývojovom
        // StrictMode prichádza, keď je dialóg už znova otvorený – tú ignoruj.
        if (!closing.current && !event.currentTarget.open) requestClose();
      }}
      onKeyDown={(event) => {
        if (event.key === 'ArrowLeft') {
          event.preventDefault();
          go(-1);
        } else if (event.key === 'ArrowRight') {
          event.preventDefault();
          go(1);
        }
      }}
      className="fixed inset-0 z-50 m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden bg-black/95 p-0 text-white backdrop:bg-black">
      <div
        ref={stageRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        className={`absolute inset-0 touch-none select-none ${zoomed ? 'cursor-grab' : 'cursor-zoom-in'}`}>
        {current?.src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            ref={imgRef}
            key={current.src}
            src={current.src}
            alt={current.alt}
            referrerPolicy="no-referrer"
            decoding="async"
            draggable={false}
            onLoad={(event) => {
              natural.current = {
                width: event.currentTarget.naturalWidth,
                height: event.currentTarget.naturalHeight,
              };
            }}
            className="size-full object-contain will-change-transform"
          />
        ) : (
          <p className="flex size-full items-center justify-center text-white/70">{t('loading')}</p>
        )}
      </div>

      {/* Horná lišta: počítadlo a zatvorenie (bez plného pozadia, aby nevznikol pruh). */}
      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between gap-2 bg-gradient-to-b from-black/60 to-transparent px-2 pt-[calc(env(safe-area-inset-top)+0.5rem)] pb-6">
        <p aria-live="polite" className="px-3 text-sm font-semibold tabular-nums">
          {count > 1 ? t('counter', { current: index + 1, total: count }) : null}
        </p>
        <button
          type="button"
          autoFocus
          onClick={requestClose}
          aria-label={t('close')}
          className="pointer-events-auto flex size-11 items-center justify-center rounded-full bg-white/10 outline-none focus-visible:ring-2 focus-visible:ring-white">
          <X aria-hidden className="size-6" />
        </button>
      </div>

      {count > 1 ? (
        <>
          <button
            type="button"
            aria-label={t('prev')}
            disabled={index === 0}
            onClick={() => go(-1)}
            className="absolute top-1/2 left-2 flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 outline-none focus-visible:ring-2 focus-visible:ring-white disabled:opacity-0 md:left-4 md:size-12">
            <ChevronLeft aria-hidden className="size-7" />
          </button>
          <button
            type="button"
            aria-label={t('next')}
            disabled={index >= count - 1}
            onClick={() => go(1)}
            className="absolute top-1/2 right-2 flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 outline-none focus-visible:ring-2 focus-visible:ring-white disabled:opacity-0 md:right-4 md:size-12">
            <ChevronRight aria-hidden className="size-7" />
          </button>
        </>
      ) : null}

      <p className="pointer-events-none absolute inset-x-0 bottom-0 px-4 pb-[calc(env(safe-area-inset-bottom)+1rem)] text-center text-xs text-white/60">
        {zoomed ? t('hintZoomed') : t('hint')}
      </p>
    </dialog>
  );
}
