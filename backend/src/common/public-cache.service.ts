import { Inject, Injectable, Optional } from "@nestjs/common";
import { AppError } from "./contracts";
import { DEFAULT_MESSAGES } from "./error-codes";

/** Optional DI token: tests (and a future config) can override the bounds. */
export const PUBLIC_CACHE_OPTIONS = "PUBLIC_CACHE_OPTIONS";

interface Entry {
  value: unknown;
  expiresAt: number;
  size: number;
  tags: readonly string[];
}

export interface PublicCacheOptions {
  /** Max number of entries (oldest evicted first). */
  maxEntries?: number;
  /** Approximate max total size of the cached JSON, in bytes. */
  maxBytes?: number;
  /** Clock, injectable for tests. */
  now?: () => number;
}

/**
 * Short-TTL in-process cache for the hottest PUBLIC, anonymous GETs (category list, product list/detail, brands, site settings,
 * home content, campaigns). One API process = exact explicit invalidation; the TTL bounds staleness if that ever changes.
 *
 *  - Single flight: concurrent misses for one key share ONE loader call (a traffic spike costs one query set, not N).
 *  - Failures are never cached (the loader's rejection is passed to every waiter, the next request retries).
 *  - Invalidation by tag, or everything. A generation counter stops a load that STARTED before an invalidation from
 *    storing its (possibly stale) result after it.
 *  - Bounded by entry count and approximate bytes, so a flood of unique keys (`?q=random`) cannot grow memory without limit.
 *
 * Never put anything user-specific in here: callers pass only public endpoints (no cookie, no user id in the key).
 */
@Injectable()
export class PublicCacheService {
  private readonly entries = new Map<string, Entry>();
  private readonly inflight = new Map<string, Promise<unknown>>();
  private generation = 0;
  private bytes = 0;
  private readonly maxEntries: number;
  private readonly maxBytes: number;
  private readonly now: () => number;
  private hits = 0;
  private misses = 0;
  private shed = 0;
  private shedGuard: (() => boolean) | null = null;
  private shedRetryAfterS = 3;
  private enabled = true;

  constructor(@Optional() @Inject(PUBLIC_CACHE_OPTIONS) options: PublicCacheOptions = {}) {
    this.maxEntries = options.maxEntries ?? 1500;
    this.maxBytes = options.maxBytes ?? 48 * 1024 * 1024;
    this.now = options.now ?? Date.now;
  }

  /** Off = every call runs its loader (used when NODE_ENV=test or PUBLIC_CACHE_ENABLED=false). */
  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  /**
   * Load shedding for misses: while the guard answers true (database pool queue too deep) a miss is answered 503 + Retry-After
   * instead of queueing one more query set. Hits and joins of a running load are never shed.
   */
  setShedGuard(guard: () => boolean, retryAfterSeconds = 3): void {
    this.shedGuard = guard;
    this.shedRetryAfterS = retryAfterSeconds;
  }

  /** Returns the cached value for `key`, or runs `loader` once (shared by concurrent callers) and caches it for `ttlMs`. */
  async wrap<T>(key: string, tags: readonly string[], ttlMs: number, loader: () => Promise<T>): Promise<T> {
    if (!this.enabled) return loader();
    const hit = this.entries.get(key);
    if (hit && hit.expiresAt > this.now()) {
      this.hits += 1;
      return hit.value as T;
    }
    if (hit) this.drop(key);
    const running = this.inflight.get(key);
    if (running) return running as Promise<T>;

    if (this.shedGuard?.()) {
      this.shed += 1;
      throw Object.assign(new AppError(503, "SERVICE_UNAVAILABLE", DEFAULT_MESSAGES.SERVICE_UNAVAILABLE), {
        retryAfterSeconds: this.shedRetryAfterS,
      });
    }
    this.misses += 1;
    const startedAt = this.generation;
    const promise = (async () => {
      try {
        const value = await loader();
        if (startedAt === this.generation) this.store(key, value, tags, ttlMs);
        return value;
      } finally {
        this.inflight.delete(key);
      }
    })();
    this.inflight.set(key, promise);
    return promise;
  }

  /** Drops every entry carrying one of the tags (no tags = everything). */
  invalidate(tags?: readonly string[]): number {
    this.generation += 1;
    this.inflight.clear(); // a running load must not be joined after an invalidation: its data may predate the write
    if (!tags || tags.length === 0) {
      const n = this.entries.size;
      this.entries.clear();
      this.bytes = 0;
      return n;
    }
    let dropped = 0;
    for (const [key, entry] of this.entries) {
      if (entry.tags.some((t) => tags.includes(t))) {
        this.drop(key);
        dropped += 1;
      }
    }
    return dropped;
  }

  stats() {
    return {
      entries: this.entries.size,
      bytes: this.bytes,
      hits: this.hits,
      misses: this.misses,
      shed: this.shed,
      generation: this.generation,
    };
  }

  private store(key: string, value: unknown, tags: readonly string[], ttlMs: number): void {
    let size: number;
    try {
      size = JSON.stringify(value)?.length ?? 0;
    } catch {
      return; // not serialisable: never cache
    }
    if (size > this.maxBytes / 4) return; // one huge response must not flush the cache
    this.drop(key);
    this.entries.set(key, { value, expiresAt: this.now() + ttlMs, size, tags });
    this.bytes += size;
    while (this.entries.size > this.maxEntries || this.bytes > this.maxBytes) {
      const oldest = this.entries.keys().next().value;
      if (oldest === undefined) break;
      this.drop(oldest);
    }
  }

  private drop(key: string): void {
    const entry = this.entries.get(key);
    if (!entry) return;
    this.bytes -= entry.size;
    this.entries.delete(key);
  }
}

/** Stable cache key for a query object: sorted keys, bounded length (null = too long, do not cache). */
export function cacheKey(prefix: string, query: unknown, maxLength = 600): string | null {
  const key = `${prefix}:${stable(query)}`;
  return key.length <= maxLength ? key : null;
}

function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  if (value && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    return `{${Object.keys(obj)
      .filter((k) => obj[k] !== undefined)
      .sort()
      .map((k) => `${k}:${stable(obj[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}
