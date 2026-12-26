import type { SaleSummary } from "@/lib/sale";

/** English headline for a sale, e.g. "All products 30% off" or "Selected products, up to 40% off". */
export function saleHeadlineEn(summary: SaleSummary) {
  const uniform = summary.minPercent === summary.maxPercent;
  const lead = `${summary.coversAll ? "All products" : "Selected products"}${uniform ? "" : ", up to"}`;
  return { lead, percent: `${summary.maxPercent}%`, tail: "off" };
}

/** English end time in Bangladesh time, e.g. "31 December, 11:59 pm". */
export function formatSaleEndEn(endsAt: string): string {
  const t = new Date(endsAt);
  if (Number.isNaN(t.getTime())) return "";
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Dhaka",
    day: "numeric",
    month: "long",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(t);
}
