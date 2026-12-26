import { FooterContactList, FooterSocials } from "@/components/contact/footer-business-info";
import { TOP_CATEGORIES } from "@/data/categories";
import { Logo } from "./logo";
import { SiteFooterBody } from "./site-footer-body";

/**
 * Footer over a dark gradient (the background image sits behind it). Server component: the contact details and
 * social links are read on the server; the labels follow the shopper's language in SiteFooterBody.
 */
export function SiteFooter() {
  return (
    <SiteFooterBody
      logo={<Logo inverted />}
      contact={<FooterContactList />}
      socials={<FooterSocials />}
      categories={TOP_CATEGORIES.map((c) => ({ id: c.id, slug: c.slug, name: c.name, nameEn: c.nameEn }))}
    />
  );
}
