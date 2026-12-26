"use client";

import { Clock, Mail, MapPin, Phone } from "lucide-react";
import { ContactForm } from "@/components/contact/contact-form";
import { Breadcrumb } from "@/components/shared/breadcrumb";
import { useLocale } from "@/lib/i18n/use-locale";

type ContactKind = "phone" | "email" | "address" | "hours";
export interface ContactItem {
  kind: ContactKind;
  value: string;
  href?: string;
}

const KIND_META: Record<ContactKind, { icon: typeof Phone; label: { bn: string; en: string } }> = {
  phone: { icon: Phone, label: { bn: "ফোন", en: "Phone" } },
  email: { icon: Mail, label: { bn: "ইমেইল", en: "Email" } },
  address: { icon: MapPin, label: { bn: "ঠিকানা", en: "Address" } },
  hours: { icon: Clock, label: { bn: "সময়", en: "Hours" } },
};

/** Contact page body. The business details come from the page (site settings); labels follow the chosen language. */
export function ContactView({ contacts }: { contacts: ContactItem[] }) {
  const { pick } = useLocale();
  return (
    <main className="container-page flex-1 py-8">
      <Breadcrumb items={[{ label: pick("হোম", "Home"), href: "/" }, { label: pick("যোগাযোগ", "Contact") }]} />
      <h1 className="mt-3 text-3xl font-bold tracking-tight text-ink-900">{pick("যোগাযোগ করুন", "Contact us")}</h1>
      <p className="mt-2 max-w-2xl text-ink-600">{pick("আমাদের দল আপনার প্রশ্নের উত্তর দিতে প্রস্তুত। নিচের ফর্ম পূরণ করুন অথবা সরাসরি যোগাযোগ করুন।", "Our team is ready to answer your questions. Fill in the form below or get in touch directly.")}</p>

      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-[360px_minmax(0,1fr)]">
        <ul className="min-w-0 space-y-3 [overflow-wrap:anywhere]">
          {contacts.map(({ kind, value, href }) => {
            const { icon: Icon, label } = KIND_META[kind];
            return (
              <li key={kind} className="flex gap-4 rounded-2xl glass p-5 ">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600"><Icon className="size-5" aria-hidden /></span>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-ink-500">{pick(label.bn, label.en)}</p>
                  {href ? (
                    <a href={href} className="break-all font-semibold text-ink-900 hover:text-brand-700">{value}</a>
                  ) : (
                    <p className="font-semibold text-ink-900">{value}</p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
        <ContactForm />
      </div>
    </main>
  );
}
