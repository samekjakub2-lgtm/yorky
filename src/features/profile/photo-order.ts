/**
 * Poradie profilových fotiek (prvá = profilová, zobrazuje sa v Okolí). Čisté funkcie nad
 * zoznamom ID – server (RPC `reorder_my_photos`) dostane vždy celé nové poradie.
 */

/** Presunie fotku na začiatok – stane sa profilovou. */
export function moveToFront(ids: readonly string[], id: string): string[] {
  if (!ids.includes(id)) return [...ids];
  return [id, ...ids.filter((x) => x !== id)];
}

/** Posunie fotku o `delta` miest (−1 dopredu, +1 dozadu); na okraji zoznamu sa nič nezmení. */
export function moveBy(ids: readonly string[], id: string, delta: number): string[] {
  const from = ids.indexOf(id);
  const to = from + delta;
  if (from === -1 || to < 0 || to >= ids.length) return [...ids];
  const next = [...ids];
  next.splice(from, 1);
  next.splice(to, 0, id);
  return next;
}

/** Je poradie iné ako pôvodné? (Zbytočné volania RPC posielať netreba.) */
export function isSameOrder(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((x, i) => x === b[i]);
}

/** Presunie fotku na index `to` (pri ťahaní prstom); mimo rozsahu sa nič nezmení. */
export function moveTo(ids: readonly string[], id: string, to: number): string[] {
  const from = ids.indexOf(id);
  if (from === -1 || to < 0 || to >= ids.length) return [...ids];
  return moveBy(ids, id, to - from);
}
