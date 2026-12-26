/** English wording for the payment methods; the Bengali text comes from lib/checkout or the API. */
const PAYMENT_LABEL_EN: Record<string, string> = {
  cod: "Cash on delivery",
  bkash: "bKash",
  nagad: "Nagad",
  rocket: "Rocket",
  sslcommerz: "SSLCommerz (card / mobile banking)",
  card: "Debit / credit card",
};

const PAYMENT_DESCRIPTION_EN: Record<string, string> = {
  cod: "Pay in cash when you receive your items",
  bkash: "Send Money, then enter the TrxID",
  nagad: "Send Money, then enter the TrxID",
  rocket: "Send Money, then enter the TrxID",
  sslcommerz: "Pay on the secure payment page",
  card: "Simulation only, card details are not stored",
};

/** Payment method name in the active language. Unknown methods keep the Bengali text they came with. */
export function paymentMethodName(method: string, bnLabel: string, locale: "bn" | "en"): string {
  const name = PAYMENT_LABEL_EN[method];
  if (!name) return bnLabel;
  // A raw code (no stored label, e.g. "rocket") reads better as the method's name in Bengali too.
  return locale === "en" ? name : bnLabel === method ? name : bnLabel;
}

/** Payment option label or description in the active language. */
export function paymentOptionText(method: string, field: "label" | "description", bnText: string, locale: "bn" | "en"): string {
  if (locale !== "en") return bnText;
  const table = field === "label" ? PAYMENT_LABEL_EN : PAYMENT_DESCRIPTION_EN;
  return table[method] ?? bnText;
}
