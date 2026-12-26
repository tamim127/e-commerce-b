/** English wording for the payment methods; the Bengali text comes from lib/checkout or the API. */
const PAYMENT_LABEL_EN: Record<string, string> = {
  cod: "Cash on delivery",
  bkash: "bKash",
  nagad: "Nagad",
  card: "Debit / credit card",
};

const PAYMENT_DESCRIPTION_EN: Record<string, string> = {
  cod: "Pay in cash when you receive your items",
  bkash: "Simulation only, no real transaction happens",
  nagad: "Simulation only, no real transaction happens",
  card: "Simulation only, card details are not stored",
};

/** Payment method name in the active language. Unknown methods keep the Bengali text they came with. */
export function paymentMethodName(method: string, bnLabel: string, locale: "bn" | "en"): string {
  return locale === "en" ? (PAYMENT_LABEL_EN[method] ?? bnLabel) : bnLabel;
}

/** Payment option label or description in the active language. */
export function paymentOptionText(method: string, field: "label" | "description", bnText: string, locale: "bn" | "en"): string {
  if (locale !== "en") return bnText;
  const table = field === "label" ? PAYMENT_LABEL_EN : PAYMENT_DESCRIPTION_EN;
  return table[method] ?? bnText;
}
