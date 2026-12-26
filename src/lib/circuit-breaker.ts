import { unstable_rethrow } from "next/navigation";

/**
 * Minimal circuit breaker for server-side data sources.
 *
 * After a failure the breaker stays open for `cooldownMs`; while open, calls fail immediately with the last
 * error instead of calling a feed that is already down (and waiting for its timeout on every request).
 * The reset uses a timer rather than reading the clock, so it is safe during prerendering.
 */

export interface Breaker {
  run<T>(fn: () => Promise<T>): Promise<T>;
  readonly isOpen: boolean;
}

export function createBreaker(options: { cooldownMs: number; onOpen?: (error: unknown) => void }): Breaker {
  let open = false;
  let lastError: unknown = null;

  return {
    get isOpen() {
      return open;
    },
    async run<T>(fn: () => Promise<T>): Promise<T> {
      if (open) throw lastError;
      try {
        return await fn();
      } catch (error) {
        // Framework control flow (prerender aborts, redirects, not-found) is not a feed failure.
        unstable_rethrow(error);
        open = true;
        lastError = error;
        options.onOpen?.(error);
        const timer = setTimeout(() => {
          open = false;
        }, options.cooldownMs);
        // Never keep a process alive just for the reset timer.
        (timer as { unref?: () => void }).unref?.();
        throw error;
      }
    },
  };
}
