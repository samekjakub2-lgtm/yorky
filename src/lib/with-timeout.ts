/**
 * Promise s časovým limitom: ak sa nevyrieši do `ms`, odmietne sa chybou `timeout`.
 * Chráni obrazovky pred nekonečným „Načítavam…“ (zaseknutá sieť, zámok auth relácie, prehliadač,
 * ktorý nikdy nezavolá callback geolokácie).
 */
export function withTimeout<T>(promise: PromiseLike<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms);
    Promise.resolve(promise).then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error instanceof Error ? error : new Error('unknown'));
      },
    );
  });
}
