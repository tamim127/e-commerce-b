import Link from "next/link";
import { ProductCard } from "@/components/product/product-card";
import { EmptyState } from "@/components/shared/empty-state";
import { ProductGrid } from "@/components/shared/product-grid";
import { SectionHeading } from "@/components/shared/section-heading";
import { LocalizedNav, LocalizedText } from "@/components/shared/localized-text";
import { toBengaliDigits } from "@/lib/format";
import {
  BUDGETS,
  INTERESTS,
  OCCASIONS,
  RECIPIENTS,
  giftHref,
  type GiftResults,
  type GiftState,
} from "@/lib/gift-finder";
import { cn } from "@/lib/utils";

interface GiftFinderPanelProps {
  state: GiftState;
  /** null until the first two answers (recipient and budget) are chosen. */
  results: GiftResults | null;
}

/* English copy for the gift finder options. The option data in `src/lib/gift-finder.ts` is Bengali only. */
const RECIPIENT_EN: Record<string, { label: string; hint: string }> = {
  partner: { label: "Partner", hint: "Husband or wife" },
  parent: { label: "Parents", hint: "Mum or dad" },
  friend: { label: "Friend or sibling", hint: "Someone close" },
  child: { label: "Child", hint: "Little one or teen" },
  colleague: { label: "Colleague", hint: "Office or acquaintance" },
  self: { label: "Myself", hint: "A little treat for you" },
};
const BUDGET_EN: Record<string, string> = {
  "under-1000": "Under ৳1,000",
  "1000-3000": "৳1,000 – ৳3,000",
  "3000-10000": "৳3,000 – ৳10,000",
  "over-10000": "Over ৳10,000",
};
const OCCASION_EN: Record<string, string> = {
  birthday: "Birthday",
  eid: "Eid",
  boishakh: "Pohela Boishakh",
  anniversary: "Anniversary",
  thanks: "Thanks or good wishes",
  none: "No special occasion",
};
const INTEREST_EN: Record<string, string> = {
  any: "Anything",
  fashion: "Clothing & shoes",
  electronics: "Gadgets",
  beauty: "Beauty & care",
  home: "Home & decor",
  gifts: "Gifts & lifestyle",
};

const chip =
  "inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600";

/**
 * Gift finder (#13): four answer groups rendered as plain links (no JavaScript needed). The first two answers
 * (recipient, budget) are required; occasion and interest refine the list. Results are real catalogue products.
 */
export function GiftFinderPanel({ state, results }: GiftFinderPanelProps) {
  const occasion = OCCASIONS.find((o) => o.value === state.occasion);
  const recipient = RECIPIENTS.find((r) => r.value === state.who);
  const budget = BUDGETS.find((b) => b.value === state.budget);
  const showOccasion = occasion && state.occasion !== "none";
  const eyebrowBn = [recipient?.label, budget?.label, showOccasion ? occasion.label : null].filter(Boolean).join(" · ");
  const eyebrowEn = [
    recipient ? RECIPIENT_EN[recipient.value]?.label : null,
    budget ? BUDGET_EN[budget.value] : null,
    showOccasion && occasion ? OCCASION_EN[occasion.value] : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="mt-6">
      <header className="max-w-2xl">
        <p className="eyebrow text-brand-700"><LocalizedText bn="উপহার সহায়িকা" en="Gift guide" /></p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-ink-900 sm:text-4xl">
          <LocalizedText bn="কাকে উপহার দেবেন?" en="Who is the gift for?" />
        </h1>
        <p className="mt-3 text-[15px] leading-relaxed text-ink-600">
          <LocalizedText
            bn="চারটি ছোট প্রশ্নের উত্তর দিন। প্রথম দুটি বাছাই করলেই পণ্যের তালিকা দেখাবে; বাকি দুটি দিয়ে তালিকা আরও মেলানো যায়।"
            en="Answer four short questions. The first two show a product list; the last two help narrow it down."
          />
        </p>
      </header>

      <LocalizedNav label={{ bn: "উপহারের প্রশ্নসমূহ", en: "Gift questions" }} className="mt-8 space-y-6">
        <QuizGroup title={<LocalizedText bn="১. কার জন্য?" en="1. Who is it for?" />} required>
          {RECIPIENTS.map((option) => (
            <Chip
              key={option.value}
              href={giftHref(state, { who: option.value })}
              selected={state.who === option.value}
              hint={<LocalizedText bn={option.hint} en={RECIPIENT_EN[option.value]?.hint ?? option.hint} />}
            >
              <LocalizedText bn={option.label} en={RECIPIENT_EN[option.value]?.label ?? option.label} />
            </Chip>
          ))}
        </QuizGroup>

        <QuizGroup title={<LocalizedText bn="২. বাজেট" en="2. Budget" />} required>
          {BUDGETS.map((option) => (
            <Chip key={option.value} href={giftHref(state, { budget: option.value })} selected={state.budget === option.value}>
              <LocalizedText bn={option.label} en={BUDGET_EN[option.value] ?? option.label} />
            </Chip>
          ))}
        </QuizGroup>

        <QuizGroup title={<LocalizedText bn="৩. উপলক্ষ (ঐচ্ছিক)" en="3. Occasion (optional)" />}>
          {OCCASIONS.map((option) => (
            <Chip key={option.value} href={giftHref(state, { occasion: option.value })} selected={state.occasion === option.value}>
              <LocalizedText bn={option.label} en={OCCASION_EN[option.value] ?? option.label} />
            </Chip>
          ))}
        </QuizGroup>

        <QuizGroup title={<LocalizedText bn="৪. কী পছন্দ? (ঐচ্ছিক)" en="4. What do they like? (optional)" />}>
          {INTERESTS.map((option) => (
            <Chip key={option.value} href={giftHref(state, { interest: option.value })} selected={state.interest === option.value}>
              <LocalizedText bn={option.label} en={INTEREST_EN[option.value] ?? option.label} />
            </Chip>
          ))}
        </QuizGroup>
      </LocalizedNav>

      <section aria-live="polite" aria-labelledby="gift-results-title" className="mt-12">
        {results === null ? (
          <p className="rounded-2xl glass p-6 text-sm text-ink-600">
            <LocalizedText
              bn="প্রথমে “কার জন্য” ও “বাজেট” বেছে নিন, তারপর উপহারের তালিকা দেখা যাবে।"
              en="First choose “Who is it for?” and “Budget”, then the gift list will appear."
            />
          </p>
        ) : (
          <>
            <SectionHeading
              eyebrow={<LocalizedText bn={eyebrowBn} en={eyebrowEn} />}
              title={
                results.total > 0 ? (
                  <LocalizedText bn={`${toBengaliDigits(results.total)}টি উপহার পাওয়া গেছে`} en={`${results.total} gifts found`} />
                ) : (
                  <LocalizedText bn="এই বাজেটে কোনো পণ্য পাওয়া যায়নি" en="No products found in this budget" />
                )
              }
              subtitle={
                <LocalizedText
                  bn="শুধু স্টকে থাকা পণ্য দেখানো হচ্ছে। দাম ও ডেলিভারি চেকআউটে চূড়ান্ত হবে।"
                  en="Only items in stock are shown. Final price and delivery are confirmed at checkout."
                />
              }
            />
            <h2 id="gift-results-title" className="sr-only">
              <LocalizedText bn="উপহারের তালিকা" en="Gift list" />
            </h2>
            {results.products.length > 0 ? (
              <ProductGrid className="mt-6">
                {results.products.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </ProductGrid>
            ) : (
              <div className="mt-6">
                <EmptyState
                  title={<LocalizedText bn="এই বাছাইয়ে পণ্য নেই" en="Nothing matches this choice" />}
                  description={<LocalizedText bn="বাজেট বা পছন্দের গ্রুপ বদলে আবার দেখুন।" en="Try a different budget or interest and check again." />}
                  action={
                    <div className="flex flex-wrap justify-center gap-2">
                      {state.budget ? (
                        <Link href={giftHref(state, { budget: undefined })} scroll={false} className={cn(chip, "border-brand-200 bg-white text-brand-800 hover:bg-brand-50")}>
                          <LocalizedText bn="যেকোনো বাজেট" en="Any budget" />
                        </Link>
                      ) : null}
                      {state.interest !== "any" ? (
                        <Link href={giftHref(state, { interest: "any" })} scroll={false} className={cn(chip, "border-brand-200 bg-white text-brand-800 hover:bg-brand-50")}>
                          <LocalizedText bn="সব গ্রুপ" en="All categories" />
                        </Link>
                      ) : null}
                    </div>
                  }
                />
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}

function QuizGroup({ title, required, children }: { title: React.ReactNode; required?: boolean; children: React.ReactNode }) {
  return (
    <fieldset className="min-w-0">
      <legend className="flex items-center gap-2 text-sm font-semibold text-ink-900">
        {title}
        {required ? <span className="sr-only"><LocalizedText bn="(প্রয়োজনীয়)" en="(required)" /></span> : null}
      </legend>
      <div className="mt-3 flex flex-wrap gap-2">{children}</div>
    </fieldset>
  );
}

function Chip({ href, selected, hint, children }: { href: string; selected: boolean; hint?: React.ReactNode; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      scroll={false}
      prefetch={false}
      aria-current={selected ? "true" : undefined}
      className={cn(chip, selected ? "border-brand-600 bg-brand-600 text-white" : "border-ink-200 bg-white text-ink-800 hover:border-brand-300 hover:text-brand-700")}
    >
      {children}
      {hint ? <span className={cn("ml-2 text-xs", selected ? "text-white/80" : "text-ink-500")}>{hint}</span> : null}
    </Link>
  );
}
