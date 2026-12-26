import { NotFoundContent } from "@/components/shared/not-found-content";

/**
 * 404 inside the storefront layout, which already renders the header, footer and mobile tab bar.
 * Without this file every (shop) page also shipped the root not-found (a second full header + footer) in its RSC payload:
 * Next.js sends each segment's not-found UI with every route under it.
 */
export default function ShopNotFound() {
  return <NotFoundContent />;
}
