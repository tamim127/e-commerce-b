/**
 * Welcome offer card rules (Features v2 #2, redesigned 2026-12-24 after owner feedback): a small dismissible card, never a
 * modal. Shown only on the home page, only to guests, at most once per 7 days, and only after the visitor engaged
 * (scrolled or stayed a few seconds). Never on cart, checkout, wishlist, account, sign-in, product or admin pages.
 */
export const WELCOME_OFFER_STORAGE_KEY = "kroybela-welcome-offer";
export const WELCOME_OFFER_INTERVAL_DAYS = 7;
/** Shown after this long on the page, or earlier once the visitor scrolls. */
export const WELCOME_OFFER_DWELL_MS = 8000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Allow-list: the card appears only here (shopping flows and every other page stay untouched). */
export const WELCOME_OFFER_PATHS = ["/"] as const;

export function isWelcomeOfferPath(pathname: string): boolean {
  return (WELCOME_OFFER_PATHS as readonly string[]).includes(pathname);
}

export interface WelcomeOfferContext {
  pathname: string;
  enabled: boolean;
  couponCode: string | null;
  signedIn: boolean;
  /** Epoch ms of the last time the popup was shown or dismissed, null if never. */
  lastShownAt: number | null;
  now: number;
}

export function shouldShowWelcomeOffer(ctx: WelcomeOfferContext): boolean {
  if (!ctx.enabled || !ctx.couponCode) return false;
  // A first-order coupon: signed-in customers usually already ordered, and the wallet (#15) shows their coupons.
  if (ctx.signedIn) return false;
  if (!isWelcomeOfferPath(ctx.pathname)) return false;
  if (ctx.lastShownAt === null) return true;
  return ctx.now - ctx.lastShownAt >= WELCOME_OFFER_INTERVAL_DAYS * DAY_MS;
}

type StorageLike = Pick<Storage, "getItem" | "setItem">;

export function readLastShown(storage: StorageLike | null | undefined): number | null {
  try {
    const raw = storage?.getItem(WELCOME_OFFER_STORAGE_KEY);
    if (!raw) return null;
    const value = Number(raw);
    return Number.isFinite(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}

/** Returns false when storage is blocked: the caller then does not show the popup (no repeat on every page). */
export function markShown(storage: StorageLike | null | undefined, now: number): boolean {
  try {
    if (!storage) return false;
    storage.setItem(WELCOME_OFFER_STORAGE_KEY, String(now));
    return true;
  } catch {
    return false;
  }
}

export function storageAvailable(storage: StorageLike | null | undefined): boolean {
  try {
    if (!storage) return false;
    const probe = `${WELCOME_OFFER_STORAGE_KEY}-probe`;
    storage.setItem(probe, "1");
    (storage as Storage).removeItem?.(probe);
    return true;
  } catch {
    return false;
  }
}
