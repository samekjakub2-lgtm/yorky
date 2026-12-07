'use client';

import { type RefObject, useLayoutEffect } from 'react';

/** Výška poľa podľa obsahu: rastie do `maxHeight`, potom sa posúva vo vnútri. */
export function autoGrowSize(
  scrollHeight: number,
  maxHeight: number,
): { height: number; scrollable: boolean } {
  if (!Number.isFinite(maxHeight) || maxHeight <= 0) {
    return { height: scrollHeight, scrollable: false };
  }
  return { height: Math.min(scrollHeight, maxHeight), scrollable: scrollHeight > maxHeight };
}

/**
 * Textové pole, ktoré sa zväčšuje s písaným textom (max. podľa CSS `max-height`, potom scroll).
 * Výška sa nastavuje cez `element.style` (CSP nepovoľuje atribút `style` z HTML).
 * `onResize` dostane volajúci, keď sa výška zmení – napr. aby zoznam správ ostal dole.
 */
export function useAutoGrow(
  ref: RefObject<HTMLTextAreaElement | null>,
  value: string,
  onResize?: () => void,
) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;

    const resize = () => {
      const previous = el.style.height;
      // `auto` → scrollHeight zodpovedá obsahu (aj pri zmenšení po zmazaní/odoslaní).
      el.style.height = 'auto';
      const maxHeight = Number.parseFloat(getComputedStyle(el).maxHeight);
      const { height, scrollable } = autoGrowSize(el.scrollHeight, maxHeight);
      el.style.height = `${height}px`;
      el.style.overflowY = scrollable ? 'auto' : 'hidden';
      if (previous !== el.style.height) onResize?.();
    };

    resize();
    // Zmena šírky (otočenie mobilu, okno na desktope) mení zalomenie riadkov.
    const observer = new ResizeObserver(() => {
      const width = el.clientWidth;
      if (width !== lastWidth) {
        lastWidth = width;
        resize();
      }
    });
    let lastWidth = el.clientWidth;
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref, value, onResize]);
}
