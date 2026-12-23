import { Mail } from "lucide-react";
import { LazyNewsletterForm } from "./newsletter-lazy";

export function NewsletterSection() {
  return (
    <section aria-labelledby="newsletter-title" className="container-page mt-12 mb-4">
      <div className="flex flex-col gap-6 rounded-3xl bg-ink-900 p-7 text-white sm:p-10 md:flex-row md:items-center md:justify-between">
        <div className="flex items-start gap-4">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-brand-600">
            <Mail className="size-6" aria-hidden />
          </span>
          <div className="min-w-0 [overflow-wrap:anywhere]">
            <h2 id="newsletter-title" className="text-xl font-bold">নতুন অফারের খবর পান</h2>
            <p className="mt-1 text-sm text-ink-300">সাপ্তাহিক ডিল ও নতুন পণ্যের আপডেট পেতে ইমেইল দিন।</p>
          </div>
        </div>
        <LazyNewsletterForm />
      </div>
    </section>
  );
}
