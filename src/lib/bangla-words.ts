/**
 * Amount in Bangla words for invoices ("এক হাজার পাঁচশত টাকা মাত্র"). Used when the invoice API does not send
 * `amountInWordsBn` (older API) and for tests. Indian/Bangladeshi grouping: কোটি (10^7), লক্ষ (10^5), হাজার, শত.
 */
const UNDER_HUNDRED = [
  "শূন্য", "এক", "দুই", "তিন", "চার", "পাঁচ", "ছয়", "সাত", "আট", "নয়",
  "দশ", "এগারো", "বারো", "তেরো", "চৌদ্দ", "পনেরো", "ষোল", "সতেরো", "আঠারো", "উনিশ",
  "বিশ", "একুশ", "বাইশ", "তেইশ", "চব্বিশ", "পঁচিশ", "ছাব্বিশ", "সাতাশ", "আটাশ", "ঊনত্রিশ",
  "ত্রিশ", "একত্রিশ", "বত্রিশ", "তেত্রিশ", "চৌত্রিশ", "পঁয়ত্রিশ", "ছত্রিশ", "সাঁইত্রিশ", "আটত্রিশ", "ঊনচল্লিশ",
  "চল্লিশ", "একচল্লিশ", "বিয়াল্লিশ", "তেতাল্লিশ", "চুয়াল্লিশ", "পঁয়তাল্লিশ", "ছেচল্লিশ", "সাতচল্লিশ", "আটচল্লিশ", "ঊনপঞ্চাশ",
  "পঞ্চাশ", "একান্ন", "বায়ান্ন", "তিপ্পান্ন", "চুয়ান্ন", "পঞ্চান্ন", "ছাপ্পান্ন", "সাতান্ন", "আটান্ন", "ঊনষাট",
  "ষাট", "একষট্টি", "বাষট্টি", "তেষট্টি", "চৌষট্টি", "পঁয়ষট্টি", "ছেষট্টি", "সাতষট্টি", "আটষট্টি", "ঊনসত্তর",
  "সত্তর", "একাত্তর", "বাহাত্তর", "তিয়াত্তর", "চুয়াত্তর", "পঁচাত্তর", "ছিয়াত্তর", "সাতাত্তর", "আটাত্তর", "ঊনআশি",
  "আশি", "একাশি", "বিরাশি", "তিরাশি", "চুরাশি", "পঁচাশি", "ছিয়াশি", "সাতাশি", "অষ্টআশি", "ঊননব্বই",
  "নব্বই", "একানব্বই", "বিরানব্বই", "তিরানব্বই", "চুরানব্বই", "পঁচানব্বই", "ছিয়ানব্বই", "সাতানব্বই", "আটানব্বই", "নিরানব্বই",
] as const;

/** Words for a whole number 0 .. 999 999 999 999 (above one crore the crore count is itself spelled out). */
export function integerToBanglaWords(value: number): string {
  const n = Math.trunc(Math.abs(value));
  if (n < 100) return UNDER_HUNDRED[n];
  const parts: string[] = [];
  let rest = n;
  const crore = Math.floor(rest / 10_000_000);
  rest %= 10_000_000;
  if (crore) parts.push(`${integerToBanglaWords(crore)} কোটি`);
  const lakh = Math.floor(rest / 100_000);
  rest %= 100_000;
  if (lakh) parts.push(`${UNDER_HUNDRED[lakh]} লক্ষ`);
  const thousand = Math.floor(rest / 1000);
  rest %= 1000;
  if (thousand) parts.push(`${UNDER_HUNDRED[thousand]} হাজার`);
  const hundred = Math.floor(rest / 100);
  rest %= 100;
  if (hundred) parts.push(`${UNDER_HUNDRED[hundred]}শত`);
  if (rest) parts.push(UNDER_HUNDRED[rest]);
  return parts.join(" ");
}

/** "এক হাজার পাঁচশত টাকা মাত্র"; paisa when present: "… টাকা পঞ্চাশ পয়সা মাত্র". */
export function amountInBanglaWords(amount: number): string {
  if (!Number.isFinite(amount)) return "";
  const paisaTotal = Math.round(Math.abs(amount) * 100);
  const taka = Math.floor(paisaTotal / 100);
  const paisa = paisaTotal % 100;
  return `${integerToBanglaWords(taka)} টাকা${paisa ? ` ${UNDER_HUNDRED[paisa]} পয়সা` : ""} মাত্র`;
}
