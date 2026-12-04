/**
 * Čistá „fyzika“ kariet – bez DOM, aby sa dala testovať. Hodnoty sú v px a ms.
 */

/** Posun, od ktorého sa pohyb považuje za ťah (pod ním je to ťuknutie). */
export const DRAG_START_PX = 8;
/** Podiel šírky karty, za ktorým karta po pustení odletí. */
export const SWIPE_DISTANCE_RATIO = 0.3;
/** Rýchlosť (px/ms), pri ktorej odletí aj kratší ťah (rýchle švihnutie). */
export const SWIPE_VELOCITY = 0.5;
/** Najväčšia rotácia karty pri ťahaní. */
export const MAX_ROTATION_DEG = 12;

export type SwipeDirection = 'like' | 'pass';

/** Je pohyb už ťah? Iba po prekročení prahu a pri prevahe vodorovného smeru. */
export function isHorizontalDrag(dx: number, dy: number): boolean {
  return Math.hypot(dx, dy) >= DRAG_START_PX && Math.abs(dx) >= Math.abs(dy);
}

/** Bol pohyb natoľko malý, že ide o ťuknutie? */
export function isTap(dx: number, dy: number): boolean {
  return Math.hypot(dx, dy) < DRAG_START_PX;
}

/** Rotácia karty podľa posunu po osi X (obmedzená na ±MAX_ROTATION_DEG). */
export function rotationFor(dx: number, width: number): number {
  if (width <= 0) return 0;
  const deg = (dx / width) * MAX_ROTATION_DEG * 1.5;
  return Math.max(-MAX_ROTATION_DEG, Math.min(MAX_ROTATION_DEG, deg));
}

/** Viditeľnosť štítkov „PÁČI SA MI“ (vpravo) a „PRESKOČIŤ“ (vľavo), 0–1. */
export function labelOpacity(dx: number, width: number): { like: number; pass: number } {
  const threshold = Math.max(width * SWIPE_DISTANCE_RATIO, 1);
  const value = Math.min(Math.abs(dx) / threshold, 1);
  return dx >= 0 ? { like: value, pass: 0 } : { like: 0, pass: value };
}

/**
 * Rozhodnutie po pustení karty: odletí (like/pass), alebo sa vráti (null).
 * `velocityX` je posledná rýchlosť v px/ms (kladná = doprava).
 */
export function releaseDecision(
  dx: number,
  velocityX: number,
  width: number,
): SwipeDirection | null {
  const far = Math.abs(dx) >= width * SWIPE_DISTANCE_RATIO;
  // Švihnutie sa počíta iba v smere posunu, inak by sa karta pri návrate „odrazila“.
  const flick = Math.abs(velocityX) >= SWIPE_VELOCITY && Math.sign(velocityX) === Math.sign(dx);
  if (!far && !flick) return null;
  if (dx === 0) return null;
  return dx > 0 ? 'like' : 'pass';
}

/** Cieľový posun pre odlet mimo obrazovku. */
export function flyOutX(direction: SwipeDirection, viewportWidth: number): number {
  const distance = viewportWidth * 1.5;
  return direction === 'like' ? distance : -distance;
}

/** Ťuknutie na ľavú tretinu fotky = predchádzajúca, inak ďalšia. */
export function photoStep(x: number, width: number): -1 | 1 {
  return x < width / 3 ? -1 : 1;
}

/** Ticho (ms) po poslednom evente kolieska/touchpadu, po ktorom sa gesto vyhodnotí. */
export const WHEEL_END_MS = 160;

/**
 * Vodorovný posun z eventu `wheel` v px (touchpad dvoma prstami, Shift + koliesko).
 * Vracia 0 pri prevažne zvislom pohybe. Znamienko je otočené: posun prstov doľava
 * (kladné `deltaX`) ťahá kartu doľava, rovnako ako na mobile.
 */
export function wheelDragDelta(deltaX: number, deltaY: number, deltaMode: number): number {
  if (Math.abs(deltaX) <= Math.abs(deltaY)) return 0;
  // deltaMode 1 = riadky (Firefox s myšou), 2 = strany.
  const scale = deltaMode === 1 ? 16 : deltaMode === 2 ? 400 : 1;
  return -deltaX * scale;
}
