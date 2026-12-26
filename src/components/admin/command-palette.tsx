"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { CornerDownLeft, Search, type LucideIcon } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { useLocale } from "@/lib/i18n/use-locale";

export interface PaletteItem {
  id: string;
  label: string;
  group: string;
  href: string;
  icon: LucideIcon;
  /** Extra words to match (both languages). */
  keywords?: string;
}

/**
 * Ctrl/⌘ + K jump list: every admin page the user may open plus quick actions.
 * Type to filter, ↑/↓ to move, Enter to open.
 */
export function CommandPalette({ open, onOpenChange, items }: { open: boolean; onOpenChange: (open: boolean) => void; items: PaletteItem[] }) {
  const router = useRouter();
  const { pick } = useLocale();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((i) => `${i.label} ${i.group} ${i.keywords ?? ""}`.toLowerCase().includes(q));
  }, [items, query]);

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  function go(item: PaletteItem | undefined) {
    if (!item) return;
    onOpenChange(false);
    setQuery("");
    router.push(item.href);
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(results.length - 1, a + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(0, a - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      go(results[active]);
    }
  }

  let lastGroup = "";
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) setQuery("");
      }}
    >
      <DialogContent showCloseButton={false} className="top-[18%] translate-y-0 gap-0 overflow-hidden rounded-2xl bg-white p-0 shadow-float sm:max-w-xl">
        <DialogTitle className="sr-only">{pick("দ্রুত খুঁজুন", "Quick search")}</DialogTitle>
        <div className="flex items-center gap-3 border-b border-ink-100 px-4">
          <Search className="size-4 shrink-0 text-ink-400" aria-hidden />
          <input
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            onKeyDown={onKeyDown}
            role="combobox"
            aria-expanded
            aria-controls="admin-palette-list"
            aria-activedescendant={results[active] ? `palette-${results[active].id}` : undefined}
            placeholder={pick("পেজ বা কাজ খুঁজুন…", "Search pages and actions…")}
            className="h-14 w-full bg-transparent text-base text-ink-900 outline-none placeholder:text-ink-400"
          />
          <kbd className="hidden rounded-md border border-ink-200 px-1.5 py-0.5 text-[10px] font-medium text-ink-500 sm:block">Esc</kbd>
        </div>
        <ul id="admin-palette-list" ref={listRef} role="listbox" className="max-h-[22rem] overflow-y-auto p-2">
          {results.length === 0 ? (
            <li className="px-3 py-10 text-center text-sm text-ink-500">{pick("কিছু পাওয়া যায়নি", "Nothing found")}</li>
          ) : (
            results.map((item, index) => {
              const header = item.group !== lastGroup ? item.group : null;
              lastGroup = item.group;
              const Icon = item.icon;
              const selected = index === active;
              return (
                <li key={item.id} role="presentation">
                  {header ? <p className="px-3 pt-3 pb-1 text-[11px] font-semibold tracking-wide text-ink-400 uppercase">{header}</p> : null}
                  <div
                    id={`palette-${item.id}`}
                    role="option"
                    aria-selected={selected}
                    data-index={index}
                    onMouseMove={() => setActive(index)}
                    onClick={() => go(item)}
                    className={cn(
                      "flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors",
                      selected ? "bg-brand-50 text-brand-900" : "text-ink-700",
                    )}
                  >
                    <span className={cn("grid size-8 place-items-center rounded-lg", selected ? "bg-brand-600 text-white" : "bg-ink-100 text-ink-600")}>
                      <Icon className="size-4" aria-hidden />
                    </span>
                    <span className="flex-1 truncate font-medium">{item.label}</span>
                    {selected ? <CornerDownLeft className="size-4 text-brand-700" aria-hidden /> : null}
                  </div>
                </li>
              );
            })
          )}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
