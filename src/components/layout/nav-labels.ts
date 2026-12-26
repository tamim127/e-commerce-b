/** English labels for the shared navigation links in `src/config/navigation.ts`, which are stored in Bengali. */
const NAV_LABELS_EN: Record<string, string> = {
  "/category/fashion": "New arrivals",
  "/#flash-sale": "Offers",
  "/gift-finder": "Gift finder",
  "/#brands": "Brands",
  "/track-order": "Track order",
  "/account": "My account",
  "/account/orders": "Orders",
  "/account/addresses": "Addresses",
  "/wishlist": "Wishlist",
};

/** English label for a navigation link, falling back to the stored (Bengali) label. */
export function navLinkLabelEn(link: { href: string; label: string }): string {
  return NAV_LABELS_EN[link.href] ?? link.label;
}
