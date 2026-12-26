import { Quote } from "lucide-react";
import { IS_DEMO } from "@/config/app-mode";
import { DEMO_TESTIMONIALS } from "@/config/demo";
import { RatingStars } from "@/components/shared/rating-stars";
import { SectionHeading } from "@/components/shared/section-heading";
import { LocalizedText } from "@/components/shared/localized-text";



/** Sample opinions for demo previews only: never rendered in production mode (they are not real customers). */
export function Testimonials() {
  if (!IS_DEMO) return null;
  return (
    <section aria-labelledby="testimonials-title" className="container-page mt-12">
      <SectionHeading
        eyebrow={<LocalizedText bn="নমুনা মতামত (ডেমো)" en="Sample reviews (demo)" />}
        title={<LocalizedText bn="গ্রাহকরা কী বলছেন" en="What customers say" />}
      />
      <h2 id="testimonials-title" className="sr-only">
        <LocalizedText bn="গ্রাহকদের মতামত" en="Customer reviews" />
      </h2>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {DEMO_TESTIMONIALS.map((item) => (
          <figure key={item.name} className="flex flex-col rounded-2xl glass p-6 ">
            <Quote className="size-7 text-brand-200" aria-hidden />
            <blockquote className="mt-3 flex-1 text-sm leading-relaxed text-ink-700">{item.text}</blockquote>
            <figcaption className="mt-5 flex items-center justify-between gap-2 border-t border-ink-100 pt-4">
              <div>
                <p className="text-sm font-semibold text-ink-900">{item.name}</p>
                <p className="text-xs text-ink-500">{item.city}</p>
              </div>
              <RatingStars rating={item.rating} />
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}
