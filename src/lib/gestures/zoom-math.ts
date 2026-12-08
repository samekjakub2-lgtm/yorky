/**
 * Čistá matematika pre lightbox (zoom, posúvanie, swipe) – bez DOM, aby sa dala testovať.
 * Súradnice sú v px relatívne k stredu plochy (stage); posun (x, y) je posun stredu fotky.
 */

export type Size = { width: number; height: number };
export type Point = { x: number; y: number };
export type ZoomState = { scale: number; x: number; y: number };

export const MIN_SCALE = 1;
export const MAX_SCALE = 4;
/** Dvojitý ťuk / dvojklik priblíži na túto hodnotu (opakovane späť na 1×). */
export const DOUBLE_TAP_SCALE = 2;

export const IDENTITY: ZoomState = { scale: 1, x: 0, y: 0 };

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Rozmer fotky vpísanej do plochy (object-contain) pri zoome 1×. */
export function fitContain(natural: Size, stage: Size): Size {
  if (natural.width <= 0 || natural.height <= 0) return stage;
  const ratio = Math.min(stage.width / natural.width, stage.height / natural.height);
  return { width: natural.width * ratio, height: natural.height * ratio };
}

/** Posun obmedzený tak, aby okraj zväčšenej fotky neodišiel dovnútra plochy. */
export function clampOffset(state: ZoomState, content: Size, stage: Size): ZoomState {
  const maxX = Math.max(0, (content.width * state.scale - stage.width) / 2);
  const maxY = Math.max(0, (content.height * state.scale - stage.height) / 2);
  return {
    scale: state.scale,
    x: clamp(state.x, -maxX, maxX),
    y: clamp(state.y, -maxY, maxY),
  };
}

/**
 * Zmena zoomu okolo bodu `focus` (napr. miesto ťuku alebo stred štipnutia) – bod pod prstom
 * ostane na mieste. Výsledok je obmedzený na MIN–MAX a na okraje fotky.
 */
export function zoomAt(
  state: ZoomState,
  nextScale: number,
  focus: Point,
  content: Size,
  stage: Size,
): ZoomState {
  const scale = clamp(nextScale, MIN_SCALE, MAX_SCALE);
  if (scale === MIN_SCALE) return IDENTITY;
  const ratio = scale / state.scale;
  return clampOffset(
    {
      scale,
      x: focus.x - (focus.x - state.x) * ratio,
      y: focus.y - (focus.y - state.y) * ratio,
    },
    content,
    stage,
  );
}

/** Dvojitý ťuk: z 1× na 2× okolo bodu, inak späť na 1×. */
export function toggleZoom(state: ZoomState, focus: Point, content: Size, stage: Size): ZoomState {
  return state.scale > MIN_SCALE
    ? IDENTITY
    : zoomAt(state, DOUBLE_TAP_SCALE, focus, content, stage);
}

export function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function midpoint(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

/** Ako ďaleko (podiel šírky) alebo ako rýchlo (px/ms) treba potiahnuť pre ďalšiu fotku. */
const SWIPE_DISTANCE_RATIO = 0.2;
const SWIPE_VELOCITY = 0.5;
/** Potiahnutie nadol pri 1× zatvorí lightbox. */
const DISMISS_DISTANCE = 120;

export type SwipeResult = 'next' | 'prev' | 'close' | 'none';

/** Vyhodnotenie ťahu jedným prstom pri zoome 1×. */
export function swipeResult(
  delta: Point,
  durationMs: number,
  stageWidth: number,
  index: number,
  count: number,
): SwipeResult {
  const horizontal = Math.abs(delta.x) > Math.abs(delta.y);
  if (!horizontal) return delta.y > DISMISS_DISTANCE ? 'close' : 'none';
  const fast = Math.abs(delta.x) / Math.max(durationMs, 1) > SWIPE_VELOCITY;
  const far = Math.abs(delta.x) > stageWidth * SWIPE_DISTANCE_RATIO;
  if (!fast && !far) return 'none';
  if (delta.x < 0) return index < count - 1 ? 'next' : 'none';
  return index > 0 ? 'prev' : 'none';
}

/** Rovnaký ťuk dvakrát: do 300 ms a do 30 px od prvého. */
export function isDoubleTap(
  previous: { at: number; point: Point } | null,
  at: number,
  point: Point,
): boolean {
  return previous !== null && at - previous.at < 300 && distance(previous.point, point) < 30;
}
