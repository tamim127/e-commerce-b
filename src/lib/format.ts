const BN_DIGITS = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"] as const;

/** Convert ASCII digits in a string to Bengali digits. */
export function toBengaliDigits(value: string | number): string {
  return String(value).replace(/[0-9]/g, (digit) => BN_DIGITS[Number(digit)]);
}

/** Format a Taka amount, e.g. 1299 -> "৳১,২৯৯". */
export function formatPrice(amount: number, options?: { bengaliDigits?: boolean }): string {
  const rounded = Math.round(amount);
  const grouped = new Intl.NumberFormat("en-IN").format(rounded);
  const text = `৳${grouped}`;
  return options?.bengaliDigits === false ? text : toBengaliDigits(text);
}

/** Format a plain count, e.g. 1200 -> "১,২০০". */
export function formatCount(value: number): string {
  return toBengaliDigits(new Intl.NumberFormat("en-IN").format(value));
}

/** Discount percentage between an original and a current price. */
export function discountPercent(price: number, compareAtPrice?: number): number {
  if (!compareAtPrice || compareAtPrice <= price) return 0;
  return Math.round(((compareAtPrice - price) / compareAtPrice) * 100);
}
