import type { Metadata } from "next";
import { Clock, Mail, MapPin, Phone } from "lucide-react";
import { ContactForm } from "@/components/contact/contact-form";
import { Breadcrumb } from "@/components/shared/breadcrumb";
import { getSiteInfo } from "@/services/content.service";

export const metadata: Metadata = {
  title: "যোগাযোগ",
  description: "প্রশ্ন, অভিযোগ বা অর্ডার সংক্রান্ত সহায়তার জন্য আমাদের সাথে যোগাযোগ করুন।",
};

export default async function ContactPage() {
  // Business details: admin settings via GET /content/site in production (cached), placeholders in demo.
  const site = await getSiteInfo();
  const contacts = [
    { icon: Phone, label: "ফোন", value: site.supportPhone, href: `tel:${site.supportPhone.replace(/[^+\d]/g, "")}` },
    { icon: Mail, label: "ইমেইল", value: site.supportEmail, href: `mailto:${site.supportEmail}` },
    { icon: MapPin, label: "ঠিকানা", value: site.address, href: undefined },
    { icon: Clock, label: "সময়", value: site.supportHours, href: undefined },
  ].filter((contact) => Boolean(contact.value));

  return (
    <main className="container-page flex-1 py-8">
      <Breadcrumb items={[{ label: "হোম", href: "/" }, { label: "যোগাযোগ" }]} />
      <h1 className="mt-3 text-3xl font-bold tracking-tight text-ink-900">যোগাযোগ করুন</h1>
      <p className="mt-2 max-w-2xl text-ink-600">আমাদের দল আপনার প্রশ্নের উত্তর দিতে প্রস্তুত। নিচের ফর্ম পূরণ করুন অথবা সরাসরি যোগাযোগ করুন।</p>

      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-[360px_minmax(0,1fr)]">
        <ul className="min-w-0 space-y-3 [overflow-wrap:anywhere]">
          {contacts.map(({ icon: Icon, label, value, href }) => (
            <li key={label} className="flex gap-4 rounded-2xl glass p-5 ">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600"><Icon className="size-5" aria-hidden /></span>
              <div className="min-w-0">
                <p className="text-xs font-medium text-ink-500">{label}</p>
                {href ? (
                  <a href={href} className="break-all font-semibold text-ink-900 hover:text-brand-700">{value}</a>
                ) : (
                  <p className="font-semibold text-ink-900">{value}</p>
                )}
              </div>
            </li>
          ))}
        </ul>
        <ContactForm />
      </div>
    </main>
  );
}
