"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";

const POPULAR = ["পাঞ্জাবি", "পাওয়ার ব্যাংক", "বাসমতী চাল", "স্মার্টওয়াচ", "যোগা ম্যাট"];

interface Suggestions {
  products: Array<{ slug: string; name: string; image: string; price: number }>;
  categories: Array<{ slug: string; name: string }>;
}

const EMPTY: Suggestions = { products: [], categories: [] };

export function SearchBar({ className, autoFocus = false }: { className?: string; autoFocus?: boolean }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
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
    if (!trimmed) return;
    setOpen(false);
    router.push(`/search?q=${encodeURIComponent(trimmed)}`);
  }

  const current = result && result.term === term ? result.data : null;
  const loading = term.length >= 2 && !current;

  return (
    <div className={cn("relative w-full", className)}>
      <form
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          search(query);
        }}
        className="flex w-full items-center rounded-full border border-ink-200 bg-ink-50 p-1 pl-4 transition focus-within:border-brand-500 focus-within:bg-white focus-within:ring-3 focus-within:ring-brand-500/20"
      >
        <label htmlFor="site-search" className="sr-only">পণ্য খুঁজুন</label>
        <Search className="size-4 shrink-0 text-ink-400" aria-hidden />
        <input
          id="site-search"
          type="search"
          value={query}
          autoFocus={autoFocus}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => window.setTimeout(() => setOpen(false), 150)}
          onKeyDown={(e) => {
            if (e.key === "Escape") setOpen(false);
          }}
          placeholder="পণ্য, ব্র্যান্ড বা ক্যাটাগরি খুঁজুন…"
          autoComplete="off"
          className="min-w-0 flex-1 bg-transparent px-3 py-2 text-sm text-ink-900 placeholder:text-ink-400 outline-none [&::-webkit-search-cancel-button]:hidden"
        />
        <Button type="submit" size="lg" className="h-9 rounded-full bg-brand-600 px-5 text-white hover:bg-brand-700">
          খুঁজুন
        </Button>
      </form>

      {open ? (
        <div id="search-suggestions" className="absolute top-full left-0 z-50 mt-2 max-h-[70vh] w-full overflow-y-auto rounded-2xl border border-ink-100 bg-white p-3 shadow-float">
          {term.length === 0 ? (
            <div className="p-1">
              <p className="mb-2 text-xs font-semibold text-ink-500">জনপ্রিয় অনুসন্ধান</p>
              <div className="flex flex-wrap gap-2">
                {POPULAR.map((term) => (
                  <button
                    key={term}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setQuery(term);
                      search(term);
                    }}
                    className="rounded-full bg-ink-100 px-3 py-1 text-sm text-ink-700 transition hover:bg-brand-50 hover:text-brand-700"
                  >
                    {term}
                  </button>
                ))}
              </div>
            </div>
          ) : term.length < 2 ? (
            <p className="p-2 text-sm text-ink-500">কমপক্ষে ২টি অক্ষর লিখুন</p>
          ) : loading ? (
            <p className="p-2 text-sm text-ink-500" role="status">খোঁজা হচ্ছে…</p>
          ) : current && current.products.length === 0 && current.categories.length === 0 ? (
            <div className="p-2 text-sm text-ink-600" role="status">
              “{term}” এর জন্য কিছু পাওয়া যায়নি।
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => search(term)} className="mt-1 block font-semibold text-brand-700 hover:underline">
                তবু অনুসন্ধান করুন →
              </button>
            </div>
          ) : current ? (
            <div className="space-y-3">
              {current.categories.length > 0 ? (
                <div>
                  <p className="px-2 pb-1 text-xs font-semibold text-ink-500">ক্যাটাগরি</p>
                  <ul>
                    {current.categories.map((c) => (
                      <li key={c.slug}>
                        <Link href={`/category/${c.slug}`} onClick={() => setOpen(false)} className="block rounded-lg px-2 py-2 text-sm text-ink-800 hover:bg-brand-50 hover:text-brand-700">
                          {c.name}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {current.products.length > 0 ? (
                <div>
                  <p className="px-2 pb-1 text-xs font-semibold text-ink-500">পণ্য</p>
                  <ul>
                    {current.products.map((p) => (
                      <li key={p.slug}>
                        <Link href={`/product/${p.slug}`} onClick={() => setOpen(false)} className="flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-ink-50">
                          <span className="relative size-10 shrink-0 overflow-hidden rounded-md bg-ink-100">
                            <Image src={p.image} alt="" fill sizes="40px" className="object-cover" />
                          </span>
                          <span className="min-w-0 flex-1 truncate text-sm text-ink-800">{p.name}</span>
                          <span className="text-xs font-semibold text-ink-900">{formatPrice(p.price)}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => search(term)} className="block w-full rounded-lg bg-brand-50 px-3 py-2 text-center text-sm font-semibold text-brand-800 hover:bg-brand-100">
                “{term}” এর সব ফলাফল দেখুন
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
