"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, LayoutGrid } from "lucide-react";
import type { Category } from "@/types";
import { cn } from "@/lib/utils";

export interface CategoryTree extends Category {
  children: Category[];
}

interface MainNavigationProps {
  categories: CategoryTree[];
}

/** Desktop category bar with a hover/focus mega menu for each top-level category. */
export function MainNavigation({ categories }: MainNavigationProps) {
  const [openId, setOpenId] = useState<string | null>(null);
  const rootRef = useRef<HTMLElement>(null);

  // Close the open panel when clicking outside or pressing Escape.
  useEffect(() => {
    function onPointer(event: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpenId(null);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpenId(null);
    }
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  return (
    <nav ref={rootRef} aria-label="প্রধান নেভিগেশন" className="relative hidden xl:block">
      <ul className="flex items-center gap-1">
        <li>
          <Link href="/categories" className="flex items-center gap-2 whitespace-nowrap rounded-lg bg-brand-700 px-3 py-2 text-sm font-semibold text-white transition hover:bg-brand-800">
            <LayoutGrid className="size-4" aria-hidden />
            সব ক্যাটাগরি
          </Link>
        </li>
        {categories.map((category) => {
          const isOpen = openId === category.id;
          const panelId = `mega-${category.id}`;
          return (
            <li key={category.id} onMouseEnter={() => setOpenId(category.id)} onMouseLeave={() => setOpenId(null)}>
              <div className="flex items-center">
                <Link href={`/category/${category.slug}`} className="whitespace-nowrap rounded-lg px-2 py-2 text-sm font-medium text-ink-700 transition hover:bg-ink-100 hover:text-brand-700" onFocus={() => setOpenId(category.id)}>
                  {category.name}
                </Link>
                {category.children.length > 0 ? (
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    aria-label={`${category.name} — উপ-ক্যাটাগরি দেখুন`}
                    onClick={() => setOpenId(isOpen ? null : category.id)}
                    className="rounded-md p-1 text-ink-400 transition hover:text-ink-700"
                  >
                    <ChevronDown className={cn("size-4 transition-transform", isOpen && "rotate-180")} aria-hidden />
                  </button>
                ) : null}
              </div>
              {isOpen && category.children.length > 0 ? (
                <div id={panelId} className="absolute top-full right-0 left-0 z-40 mt-1 rounded-2xl glass-strong p-6 animate-fade-up">
                  <div className="grid grid-cols-[1fr_1fr_1fr_280px] gap-6">
                    <div className="col-span-3 grid grid-cols-3 gap-x-6 gap-y-1">
                      <p className="col-span-3 mb-2 text-sm font-bold text-ink-900">{category.nameEn}</p>
                      {category.children.map((child) => (
                        <Link key={child.id} href={`/category/${child.slug}`} onClick={() => setOpenId(null)} className="rounded-lg px-2 py-2 text-sm text-ink-600 transition hover:bg-brand-50 hover:text-brand-700">
                          {child.name}
                        </Link>
                      ))}
                      <Link href={`/category/${category.slug}`} onClick={() => setOpenId(null)} className="col-span-3 mt-2 text-sm font-semibold text-brand-700 hover:underline">
                        {category.name}-এর সব পণ্য দেখুন →
                      </Link>
                    </div>
                    <div className="relative overflow-hidden rounded-xl bg-ink-900 p-5 text-white">
                      <p className="eyebrow text-promo-400">বিশেষ অফার</p>
                      <p className="mt-1 text-lg font-bold">{category.name}-এ আকর্ষণীয় ছাড়</p>
                      <Link href={`/category/${category.slug}`} onClick={() => setOpenId(null)} className="mt-4 inline-block rounded-lg bg-white px-4 py-2 text-sm font-semibold text-ink-900 transition hover:bg-ink-100">
                        এখনই কিনুন
                      </Link>
                    </div>
                  </div>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
