export type FlashSaleStatus = "none" | "invalid" | "upcoming" | "active" | "ended";

/** Decide whether a campaign window is running. Missing dates mean "no campaign"; unparsable or inverted dates are invalid. */
export function flashSaleStatus(startsAt: string | undefined, endsAt: string | undefined, now: number): FlashSaleStatus {
  if (!startsAt && !endsAt) return "none";
  if (!endsAt) return "invalid";
  const end = new Date(endsAt).getTime();
  const start = startsAt ? new Date(startsAt).getTime() : Number.NEGATIVE_INFINITY;
  if (Number.isNaN(end) || Number.isNaN(start) || start >= end || Number.isNaN(now)) return "invalid";
  if (now < start) return "upcoming";
  if (now >= end) return "ended";
  return "active";
}

/** Whole seconds left, never negative. */
export function secondsRemaining(endsAt: string, now: number): number {
  const end = new Date(endsAt).getTime();
  if (Number.isNaN(end)) return 0;
  return Math.max(0, Math.floor((end - now) / 1000));
}
