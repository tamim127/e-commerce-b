/**
 * Taka amounts in Bangla words for invoices (feature #18), South Asian grouping:
 * কোটি (10^7), লক্ষ (10^5), হাজার (10^3), শত (10^2) and the 0-99 word table.
 *   1500       -> "এক হাজার পাঁচশত টাকা মাত্র"
 *   125000.50  -> "এক লক্ষ পঁচিশ হাজার টাকা পঞ্চাশ পয়সা মাত্র"
 */
const UNDER_100 = [
  "শূন্য",
  "এক",
  "দুই",
  "তিন",
  "চার",
  "পাঁচ",
  "ছয়",
  "সাত",
  "আট",
  "নয়",
  "দশ",
  "এগারো",
  "বারো",
  "তেরো",
  "চৌদ্দ",
  "পনেরো",
  "ষোলো",
  "সতেরো",
  "আঠারো",
  "উনিশ",
  "বিশ",
  "একুশ",
  "বাইশ",
  "তেইশ",
  "চব্বিশ",
  "পঁচিশ",
  "ছাব্বিশ",
  "সাতাশ",
  "আটাশ",
  "ঊনত্রিশ",
  "ত্রিশ",
  "একত্রিশ",
  "বত্রিশ",
  "তেত্রিশ",
  "চৌত্রিশ",
  "পঁয়ত্রিশ",
  "ছত্রিশ",
  "সাঁইত্রিশ",
  "আটত্রিশ",
  "ঊনচল্লিশ",
  "চল্লিশ",
  "একচল্লিশ",
  "বিয়াল্লিশ",
  "তেতাল্লিশ",
  "চুয়াল্লিশ",
  "পঁয়তাল্লিশ",
  "ছেচল্লিশ",
  "সাতচল্লিশ",
  "আটচল্লিশ",
  "ঊনপঞ্চাশ",
  "পঞ্চাশ",
  "একান্ন",
  "বায়ান্ন",
  "তিপ্পান্ন",
  "চুয়ান্ন",
  "পঞ্চান্ন",
  "ছাপ্পান্ন",
  "সাতান্ন",
  "আটান্ন",
  "ঊনষাট",
  "ষাট",
  "একষট্টি",
  "বাষট্টি",
  "তেষট্টি",
  "চৌষট্টি",
  "পঁয়ষট্টি",
  "ছেষট্টি",
  "সাতষট্টি",
  "আটষট্টি",
  "ঊনসত্তর",
  "সত্তর",
  "একাত্তর",
  "বাহাত্তর",
  "তিয়াত্তর",
  "চুয়াত্তর",
  "পঁচাত্তর",
  "ছিয়াত্তর",
  "সাতাত্তর",
  "আটাত্তর",
  "ঊনআশি",
  "আশি",
  "একাশি",
  "বিরাশি",
  "তিরাশি",
  "চুরাশি",
  "পঁচাশি",
  "ছিয়াশি",
  "সাতাশি",
  "আটাশি",
  "ঊননব্বই",
  "নব্বই",
  "একানব্বই",
  "বিরানব্বই",
  "তিরানব্বই",
  "চুরানব্বই",
  "পঁচানব্বই",
  "ছিয়ানব্বই",
  "সাতানব্বই",
  "আটানব্বই",
  "নিরানব্বই",
] as const;

/** Words for a non-negative safe integer (no "টাকা"); 0 -> "শূন্য". */
export function integerToBanglaWords(n: number): string {
  if (!Number.isSafeInteger(n) || n < 0) throw new RangeError("integerToBanglaWords: expected a non-negative safe integer");
  if (n === 0) return UNDER_100[0];
  const parts: string[] = [];
  const crore = Math.floor(n / 10_000_000);
  let rest = n % 10_000_000;
  if (crore > 0) parts.push(`${integerToBanglaWords(crore)} কোটি`);
  const lakh = Math.floor(rest / 100_000);
  rest %= 100_000;
  if (lakh > 0) parts.push(`${UNDER_100[lakh]} লক্ষ`);
  const thousand = Math.floor(rest / 1000);
  rest %= 1000;
  if (thousand > 0) parts.push(`${UNDER_100[thousand]} হাজার`);
  const hundred = Math.floor(rest / 100);
  rest %= 100;
  if (hundred > 0) parts.push(`${UNDER_100[hundred]}শত`);
  if (rest > 0) parts.push(UNDER_100[rest]);
  return parts.join(" ");
}

/** Integer paisa -> "… টাকা … পয়সা মাত্র". */
export function paisaToBanglaWords(paisa: number): string {
  if (!Number.isSafeInteger(paisa) || paisa < 0) throw new RangeError("paisaToBanglaWords: expected non-negative integer paisa");
  const taka = Math.floor(paisa / 100);
  const p = paisa % 100;
  if (taka === 0 && p > 0) return `${UNDER_100[p]} পয়সা মাত্র`;
  return `${integerToBanglaWords(taka)} টাকা${p > 0 ? ` ${UNDER_100[p]} পয়সা` : ""} মাত্র`;
}

/** Taka (number, up to 2 decimals) -> words. Rounds to the nearest paisa. */
export function takaToBanglaWords(amount: number): string {
  if (!Number.isFinite(amount) || amount < 0) throw new RangeError("takaToBanglaWords: expected a non-negative amount");
  return paisaToBanglaWords(Math.round(amount * 100));
}
