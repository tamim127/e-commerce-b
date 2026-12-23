import { Breadcrumb } from "@/components/shared/breadcrumb";
import { SITE_CONFIG } from "@/config/site";
import { toBengaliDigits } from "@/lib/format";

interface LegalPageProps {
  title: string;
  updated: string;
  intro?: string;
  children: React.ReactNode;
}

/** Shared frame for policy pages: breadcrumb, title, last-updated date and readable text width. */
export function LegalPage({ title, updated, intro, children }: LegalPageProps) {
  return (
    <main className="container-page flex-1 py-8">
      <Breadcrumb items={[{ label: "হোম", href: "/" }, { label: title }]} />
      <header className="mt-3 mb-8 max-w-3xl">
        <h1 className="text-3xl font-bold tracking-tight text-ink-900">{title}</h1>
        <p className="mt-2 text-sm text-ink-500">সর্বশেষ হালনাগাদ: {updated}</p>
        {intro ? <p className="mt-4 text-[15px] leading-relaxed text-ink-700">{intro}</p> : null}
      </header>
      <article className="max-w-3xl space-y-8 rounded-2xl glass p-6 text-[15px] leading-relaxed text-ink-700 sm:p-10">
        {children}
      </article>
      <p className="mt-6 max-w-3xl text-sm text-ink-500">
        প্রশ্ন থাকলে যোগাযোগ করুন: {[SITE_CONFIG.supportEmail, SITE_CONFIG.supportPhone].filter(Boolean).join(" · ") || "যোগাযোগ পাতা দেখুন"}
      </p>
    </main>
  );
}

export function LegalSection({ id, title, children }: { id?: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={id ? `${id}-title` : undefined} className="space-y-3 scroll-mt-40">
      <h2 id={id ? `${id}-title` : undefined} className="text-lg font-bold text-ink-900">{title}</h2>
      {children}
    </section>
  );
}

export function BulletList({ items }: { items: string[] }) {
  return (
    <ul className="list-disc space-y-1.5 pl-5">
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}

export const UPDATED_DATE = `${toBengaliDigits("১৪")} ডিসেম্বর ${toBengaliDigits(2026)}`;
