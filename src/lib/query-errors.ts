/** Vyčerpaný limit na serveri (`private.check_rate_limit`). */
export function isRateLimited(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P0429';
}

/** `retry` pre TanStack Query: jeden pokus navyše, na limite žiadny – zbytočne by zaťažil server. */
export function retryUnlessRateLimited(failureCount: number, error: unknown): boolean {
  return failureCount < 1 && !isRateLimited(error);
}
