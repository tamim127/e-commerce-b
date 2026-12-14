import { Quote } from "lucide-react";
import { RatingStars } from "@/components/shared/rating-stars";
import { SectionHeading } from "@/components/shared/section-heading";

const TESTIMONIALS = [
  { name: "সাবিনা আক্তার", city: "ঢাকা", rating: 5, text: "অর্ডার করার দুদিনের মধ্যে পণ্য হাতে পেয়েছি। প্যাকেজিং অসাধারণ ছিল, দামও যুক্তিসঙ্গত।" },
  { name: "রাফিউল ইসলাম", city: "চট্টগ্রাম", rating: 4.5, text: "বিকাশে পেমেন্ট সহজ ছিল। গ্রোসারি আর ইলেকট্রনিকস দুটোই ভালো পেয়েছি।" },
  { name: "নুসরাত জাহান", city: "সিলেট", rating: 5, text: "কাস্টমার সাপোর্ট খুব আন্তরিক। সাইজ নিয়ে একটু সমস্যা হয়েছিল, দ্রুত সমাধান করে দিয়েছে।" },
];

export function Testimonials() {
  return (
    <section aria-labelledby="testimonials-title" className="container-page mt-12">
      <SectionHeading eyebrow="গ্রাহকের মতামত" title="গ্রাহকরা কী বলছেন" />
      <h2 id="testimonials-title" className="sr-only">গ্রাহকদের মতামত</h2>
      <div className="grid gap-4 md:grid-cols-3">
        {TESTIMONIALS.map((item) => (
          <figure key={item.name} className="flex flex-col rounded-2xl bg-white p-6 shadow-card">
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
