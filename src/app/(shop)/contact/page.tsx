import type { Metadata } from "next";
import { getSiteInfo } from "@/services/content.service";
import { ContactView, type ContactItem } from "./contact-view";

export const metadata: Metadata = {
  title: "যোগাযোগ",
  description: "প্রশ্ন, অভিযোগ বা অর্ডার সংক্রান্ত সহায়তার জন্য আমাদের সাথে যোগাযোগ করুন।",
};

export default async function ContactPage() {
  // Business details: admin settings via GET /content/site in production (cached), placeholders in demo.
  const site = await getSiteInfo();
  const contacts: ContactItem[] = [
    { kind: "phone", value: site.supportPhone, href: `tel:${site.supportPhone.replace(/[^+\d]/g, "")}` },
    { kind: "email", value: site.supportEmail, href: `mailto:${site.supportEmail}` },
    { kind: "address", value: site.address },
    { kind: "hours", value: site.supportHours },
  ].filter((contact) => Boolean(contact.value)) as ContactItem[];

  return <ContactView contacts={contacts} />;
}
