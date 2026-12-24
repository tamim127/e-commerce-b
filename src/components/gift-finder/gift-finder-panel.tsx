import Link from "next/link";
import { ProductCard } from "@/components/product/product-card";
import { EmptyState } from "@/components/shared/empty-state";
import { ProductGrid } from "@/components/shared/product-grid";
import { SectionHeading } from "@/components/shared/section-heading";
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

  return (
    <div className="mt-6">
      <header className="max-w-2xl">
        <p className="eyebrow text-brand-700">উপহার সহায়িকা</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-ink-900 sm:text-4xl">কাকে উপহার দেবেন?</h1>
        <p className="mt-3 text-[15px] leading-relaxed text-ink-600">
          চারটি ছোট প্রশ্নের উত্তর দিন। প্রথম দুটি বাছাই করলেই পণ্যের তালিকা দেখাবে; বাকি দুটি দিয়ে তালিকা আরও মেলানো যায়।
        </p>
      </header>

      <nav aria-label="উপহারের প্রশ্নসমূহ" className="mt-8 space-y-6">
        <QuizGroup title="১. কার জন্য?" required>
          {RECIPIENTS.map((option) => (
            <Chip key={option.value} href={giftHref(state, { who: option.value })} selected={state.who === option.value} hint={option.hint}>
              {option.label}
            </Chip>
          ))}
        </QuizGroup>

        <QuizGroup title="২. বাজেট" required>
          {BUDGETS.map((option) => (
            <Chip key={option.value} href={giftHref(state, { budget: option.value })} selected={state.budget === option.value}>
              {option.label}
            </Chip>
          ))}
        </QuizGroup>

        <QuizGroup title="৩. উপলক্ষ (ঐচ্ছিক)">
          {OCCASIONS.map((option) => (
            <Chip key={option.value} href={giftHref(state, { occasion: option.value })} selected={state.occasion === option.value}>
              {option.label}
            </Chip>
          ))}
        </QuizGroup>

        <QuizGroup title="৪. কী পছন্দ? (ঐচ্ছিক)">
          {INTERESTS.map((option) => (
            <Chip key={option.value} href={giftHref(state, { interest: option.value })} selected={state.interest === option.value}>
              {option.label}
            </Chip>
          ))}
        </QuizGroup>
      </nav>

      <section aria-live="polite" aria-labelledby="gift-results-title" className="mt-12">
        {results === null ? (
          <p className="rounded-2xl glass p-6 text-sm text-ink-600">প্রথমে “কার জন্য” ও “বাজেট” বেছে নিন, তারপর উপহারের তালিকা দেখা যাবে।</p>
        ) : (
          <>
            <SectionHeading
              eyebrow={[recipient?.label, budget?.label, occasion && state.occasion !== "none" ? occasion.label : null].filter(Boolean).join(" · ")}
              title={results.total > 0 ? `${toBengaliDigits(results.total)}টি উপহার পাওয়া গেছে` : "এই বাজেটে কোনো পণ্য পাওয়া যায়নি"}
              subtitle="শুধু স্টকে থাকা পণ্য দেখানো হচ্ছে। দাম ও ডেলিভারি চেকআউটে চূড়ান্ত হবে।"
            />
            <h2 id="gift-results-title" className="sr-only">উপহারের তালিকা</h2>
            {results.products.length > 0 ? (
              <ProductGrid className="mt-6">
                {results.products.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </ProductGrid>
            ) : (
              <div className="mt-6">
                <EmptyState
                  title="এই বাছাইয়ে পণ্য নেই"
                  description="বাজেট বা পছন্দের গ্রুপ বদলে আবার দেখুন।"
                  action={
                    <div className="flex flex-wrap justify-center gap-2">
                      {state.budget ? (
                        <Link href={giftHref(state, { budget: undefined })} scroll={false} className={cn(chip, "border-brand-200 bg-white text-brand-800 hover:bg-brand-50")}>
                          যেকোনো বাজেট
                        </Link>
                      ) : null}
                      {state.interest !== "any" ? (
                        <Link href={giftHref(state, { interest: "any" })} scroll={false} className={cn(chip, "border-brand-200 bg-white text-brand-800 hover:bg-brand-50")}>
                          সব গ্রুপ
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

function QuizGroup({ title, required, children }: { title: string; required?: boolean; children: React.ReactNode }) {
  return (
    <fieldset className="min-w-0">
      <legend className="flex items-center gap-2 text-sm font-semibold text-ink-900">
        {title}
        {required ? <span className="sr-only">(প্রয়োজনীয়)</span> : null}
      </legend>
      <div className="mt-3 flex flex-wrap gap-2">{children}</div>
    </fieldset>
  );
}

function Chip({ href, selected, hint, children }: { href: string; selected: boolean; hint?: string; children: React.ReactNode }) {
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
