import type { Metadata } from "next";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { NotFoundContent } from "@/components/shared/not-found-content";

export const metadata: Metadata = {
  title: "পাতাটি পাওয়া যায়নি",
  robots: { index: false, follow: false },
};

/** Global 404 (URLs that match no route): wrapped in the site header/footer so visitors can keep navigating. */
export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <NotFoundContent />
      <SiteFooter />
    </>
  );
}
