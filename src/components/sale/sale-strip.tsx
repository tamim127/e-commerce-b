import { getActiveSale } from "@/services/promotions.service";
import { SaleStripBar } from "./sale-strip-bar";

/**
 * Slim sale strip above the header on every storefront page while a real sale campaign runs. In the document flow
 * (never fixed or overlaid), so it cannot cover or intercept the header links; it scrolls away with the page.
 */
export async function SaleStrip() {
  const sale = await getActiveSale();
  if (!sale) return null;
  return <SaleStripBar id={sale.id} name={sale.name} headline={sale.headline.text} startsAt={sale.startsAt} endsAt={sale.endsAt} />;
}
