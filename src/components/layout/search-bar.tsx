"use client";

import { ProductImage } from "@/components/shared/product-image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { usePublishedSearchQuery } from "@/stores/search-query";
import { useEffect, useState, useId } from "react";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatPrice } from "@/lib/format";
import { useLocale } from "@/lib/i18n/use-locale";
import { cn } from "@/lib/utils";
import { VoiceSearchButton } from "@/components/conversion/voice-search-button";

const POPULAR = ["পাঞ্জাবি", "পাওয়ার ব্যাংক", "বাসমতী চাল", "স্মার্টওয়াচ", "যোগা ম্যাট"];

interface Suggestions {
  products: Array<{ slug: string; name: string; image: string; price: number }>;
  categories: Array<{ slug: string; name: string }>;
}

const EMPTY: Suggestions = { products: [], categories: [] };

/** One selectable row in the dropdown. Either navigates (href) or runs an action. */
interface Option {
  id: string;
  group: string;
  href?: string;
  run?: () => void;
  content: React.ReactNode;
}

export function SearchBar({ className, autoFocus = false }: { className?: string; autoFocus?: boolean }) {
  const router = useRouter();
  const { pick } = useLocale();
  // The header renders two search bars (desktop and mobile rows), so ids must be unique per instance.
  const uid = useId();
  const inputId = `site-search-${uid}`;
  const LISTBOX_ID = `search-listbox-${uid}`;
  // Show the current search term on /search; `typed` overrides it while the user edits.
  const urlQuery = usePublishedSearchQuery();
  const [typed, setTyped] = useState<string | null>(null);
  const query = typed ?? urlQuery;
  const setQuery = setTyped;
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  // Results are stored with the term they belong to, so stale responses are never shown.
  const [result, setResult] = useState<{ term: string; data: Suggestions } | null>(null);
  const term = query.trim();

  useEffect(() => {
    if (term.length < 2) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(`/api/search/suggestions?q=${encodeURIComponent(term)}`, { signal: controller.signal });
        const data = response.ok ? ((await response.json()) as Suggestions) : EMPTY;
        setResult({ term, data });
      } catch {
        if (!controller.signal.aborted) setResult({ term, data: EMPTY });
      }
    }, 250);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [term]);

  function search(value: string) {
    const trimmed = value.trim();
    if (!trimmed) {
      document.getElementById(inputId)?.focus();
      return;
    }
    setOpen(false);
    setTyped(null);
    setActive(-1);
    router.push(`/search?q=${encodeURIComponent(trimmed)}`);
  }

  const current = result && result.term === term ? result.data : null;
  const loading = term.length >= 2 && !current;
  const options = buildOptions(term, current, search, setQuery, pick);

  function activate(option: Option) {
    setOpen(false);
    setActive(-1);
    if (option.href) router.push(option.href);
    else option.run?.();
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    const key = event.key;
    if (key === "Escape") {
      event.preventDefault();
      setOpen(false);
      setActive(-1);
      return;
    }
    if (key === "ArrowDown" || key === "ArrowUp") {
      setOpen(true);
      if (options.length === 0) return;
      event.preventDefault();
      const count = options.length;
      setActive((previous) => {
        if (key === "ArrowDown") return previous < 0 ? 0 : (previous + 1) % count;
        return previous <= 0 ? count - 1 : previous - 1;
      });
      return;
    }
    if (key === "Enter" && open && active >= 0 && options[active]) {
      event.preventDefault();
      activate(options[active]);
    }
  }

  const activeOption = open && active >= 0 ? options[active] : undefined;

  return (
    <div className={cn("relative w-full", className)}>
      <form
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          search(query);
        }}
        className="flex w-full items-center rounded-full border border-ink-200 bg-white/50 p-1 pl-4 transition focus-within:border-brand-500 focus-within:bg-white focus-within:ring-3 focus-within:ring-brand-500/20"
      >
        <label htmlFor={inputId} className="sr-only">{pick("পণ্য খুঁজুন", "Search products")}</label>
        <Search className="size-4 shrink-0 text-ink-400" aria-hidden />
        <input
          id={inputId}
          data-testid="search-input"
          type="search"
          value={query}
          autoFocus={autoFocus}
          role="combobox"
          aria-expanded={open && options.length > 0}
          aria-controls={LISTBOX_ID}
          aria-autocomplete="list"
          aria-activedescendant={activeOption?.id}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(-1);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => window.setTimeout(() => setOpen(false), 150)}
          onKeyDown={handleKeyDown}
          placeholder={pick("পণ্য, ব্র্যান্ড বা ক্যাটাগরি খুঁজুন…", "Search products, brands or categories…")}
          autoComplete="off"
          className="min-w-0 flex-1 bg-transparent px-3 py-2 text-sm text-ink-900 placeholder:text-ink-400 outline-none [&::-webkit-search-cancel-button]:hidden"
        />
        <VoiceSearchButton
          onInterim={(text) => {
            setQuery(text);
            setOpen(false);
          }}
          onFinal={(text) => {
            setQuery(text);
            search(text);
          }}
        />
        <Button type="submit" size="lg" className="h-9 rounded-full bg-brand-600 px-5 text-white hover:bg-brand-700">
          {pick("খুঁজুন", "Search")}
        </Button>
      </form>

      {open ? (
        <div className="absolute top-full left-0 z-50 mt-2 max-h-[70vh] w-full overflow-y-auto rounded-2xl glass-strong p-3">
          {term.length === 1 ? <p className="p-2 text-sm text-ink-500">{pick("কমপক্ষে ২টি অক্ষর লিখুন", "Type at least 2 characters")}</p> : null}
          {loading ? <p className="p-2 text-sm text-ink-500" role="status">{pick("খোঁজা হচ্ছে…", "Searching…")}</p> : null}

          {options.length > 0 ? (
            <div id={LISTBOX_ID} role="listbox" aria-label={pick("অনুসন্ধানের পরামর্শ", "Search suggestions")} className="space-y-3">
              {options.map((option, index) => {
                const showHeading = index === 0 || options[index - 1].group !== option.group;
                const shared = {
                  id: option.id,
                  role: "option" as const,
                  "aria-selected": index === active,
                  onMouseEnter: () => setActive(index),
                  onMouseDown: (e: React.MouseEvent) => e.preventDefault(),
                  onClick: (e: React.MouseEvent) => {
                    e.preventDefault();
                    activate(option);
                  },
                  className: cn(
                    "flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left text-sm text-ink-800 transition",
                    index === active ? "bg-brand-50 text-brand-800" : "hover:bg-ink-50",
                  ),
                };
                return (
                  <div key={option.id}>
                    {showHeading && option.group ? (
                      <p role="presentation" className="px-2 pb-1 text-xs font-semibold text-ink-500">{option.group}</p>
                    ) : null}
                    {option.href ? (
                      <Link href={option.href} {...shared}>{option.content}</Link>
                    ) : (
                      <button type="button" {...shared}>{option.content}</button>
                    )}
                  </div>
                );
              })}
            </div>
          ) : null}

          {current && term.length >= 2 && current.products.length === 0 && current.categories.length === 0 ? (
            <p className="p-2 text-sm text-ink-600" role="status">{pick(`“${term}” এর জন্য কিছু পাওয়া যায়নি।`, `No results for “${term}”.`)}</p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function buildOptions(
  term: string,
  current: Suggestions | null,
  search: (value: string) => void,
  setQuery: (value: string) => void,
  pick: (bn: string, en: string) => string,
): Option[] {
  if (term.length === 0) {
    return POPULAR.map((popular) => ({
      id: `popular-${popular}`,
      group: pick("জনপ্রিয় অনুসন্ধান", "Popular searches"),
      run: () => {
        setQuery(popular);
        search(popular);
      },
      content: popular,
    }));
  }
  if (term.length < 2 || !current) return [];

  const options: Option[] = [];
  for (const category of current.categories) {
    options.push({ id: `cat-${category.slug}`, group: pick("ক্যাটাগরি", "Categories"), href: `/category/${category.slug}`, content: category.name });
  }
  for (const product of current.products) {
    options.push({
      id: `prod-${product.slug}`,
      group: pick("পণ্য", "Products"),
      href: `/product/${product.slug}`,
      content: (
        <>
          <span className="relative size-10 shrink-0 overflow-hidden rounded-md bg-ink-100">
            <ProductImage src={product.image} alt="" fill sizes="40px" className="object-cover" />
          </span>
          <span className="min-w-0 flex-1 truncate">{product.name}</span>
          <span className="text-xs font-semibold text-ink-900">{formatPrice(product.price)}</span>
        </>
      ),
    });
  }
  if (options.length > 0) {
    options.push({
      id: "search-all",
      group: "",
      run: () => search(term),
      content: <span className="block w-full text-center font-semibold text-brand-800">{pick(`“${term}” এর সব ফলাফল দেখুন`, `See all results for “${term}”`)}</span>,
    });
  } else {
    options.push({
      id: "search-anyway",
      group: "",
      run: () => search(term),
      content: <span className="block w-full font-semibold text-brand-700">{pick("তবু অনুসন্ধান করুন →", "Search anyway →")}</span>,
    });
  }
  return options;
}
