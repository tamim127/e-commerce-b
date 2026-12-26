import { randomInt } from "node:crypto";

/** Crockford-style alphabet without 0/O/1/I/L/U to avoid misreading over the phone. */
export const ORDER_NUMBER_ALPHABET = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
export const ORDER_NUMBER_RANDOM_LENGTH = 6;

/** `YYMMDD` of `now` in Asia/Dhaka (UTC+6, no DST). */
export function dhakaDateStamp(now: Date): string {
  const dhaka = new Date(now.getTime() + 6 * 60 * 60 * 1000);
  const yy = String(dhaka.getUTCFullYear() % 100).padStart(2, "0");
  const mm = String(dhaka.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dhaka.getUTCDate()).padStart(2, "0");
  return `${yy}${mm}${dd}`;
}

export function normalizeOrderNumberPrefix(prefix: string | undefined): string {
  const p = (prefix ?? "KB").trim().toUpperCase();
  if (!/^[A-Z]{1,6}$/.test(p)) throw new RangeError("ORDER_NUMBER_PREFIX must be 1-6 letters A-Z");
  return p;
}

/**
 * `KB-261223-7QK2M9`: prefix, Dhaka date, 6 random chars from a 30-symbol alphabet (~7.3e8 per day).
 * Uniqueness is guaranteed by the DB unique index; `OrdersService` retries on a collision.
 */
export function generateOrderNumber(now: Date, prefix = "KB", rand: (max: number) => number = randomInt): string {
  let suffix = "";
  for (let i = 0; i < ORDER_NUMBER_RANDOM_LENGTH; i++) suffix += ORDER_NUMBER_ALPHABET[rand(ORDER_NUMBER_ALPHABET.length)];
  return `${normalizeOrderNumberPrefix(prefix)}-${dhakaDateStamp(now)}-${suffix}`;
}

export const ORDER_NUMBER_PATTERN = /^[A-Z]{1,6}-\d{6}-[23456789ABCDEFGHJKMNPQRSTVWXYZ]{6}$/;

/** Canonical form for lookups: trimmed, upper case. */
export function normalizeOrderNumber(input: string): string {
  return input.trim().toUpperCase();
}

/** Calls `attempt` with fresh numbers until it does not report a collision (max `tries`). */
export async function withUniqueOrderNumber<T>(
  make: () => string,
  attempt: (orderNumber: string) => Promise<T>,
  isCollision: (err: unknown) => boolean,
  tries = 5,
): Promise<T> {
  let lastErr: unknown;
  for (let i = 0; i < tries; i++) {
    try {
      return await attempt(make());
    } catch (err) {
      if (!isCollision(err)) throw err;
      lastErr = err;
    }
  }
  throw lastErr;
}
