/** Free-delivery progress (Features v2 #1). The API compares the cart subtotal before discounts with the threshold. */
export type FreeDeliveryState = "off" | "empty" | "progress" | "unlocked";

export interface FreeDeliveryProgress {
  state: FreeDeliveryState;
  threshold: number;
  /** Taka still needed (0 when unlocked or off). */
  remaining: number;
  /** 0-100, rounded down so the bar never shows 100 before the threshold is reached. */
  percent: number;
}

export function freeDeliveryProgress(subtotal: number, threshold: number | null): FreeDeliveryProgress {
  if (threshold === null || !Number.isFinite(threshold) || threshold <= 0) {
    return { state: "off", threshold: 0, remaining: 0, percent: 0 };
  }
  const amount = Number.isFinite(subtotal) ? Math.max(0, subtotal) : 0;
  if (amount === 0) return { state: "empty", threshold, remaining: threshold, percent: 0 };
  if (amount >= threshold) return { state: "unlocked", threshold, remaining: 0, percent: 100 };
  const remaining = Math.ceil(threshold - amount);
  return { state: "progress", threshold, remaining, percent: Math.min(99, Math.floor((amount / threshold) * 100)) };
}
