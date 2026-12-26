"use client";

import { useRef, useState } from "react";
import { cn } from "@/lib/utils";

export interface ProductTab {
  id: string;
  label: React.ReactNode;
  panel: React.ReactNode;
}

/** Accessible tabs (arrow keys move between tabs). Panels are server-rendered and only toggled here. */
export function ProductTabs({ tabs, labelledBy }: { tabs: ProductTab[]; labelledBy: string }) {
  const [active, setActive] = useState(tabs[0]?.id ?? "");
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  function focusTab(index: number) {
    const next = (index + tabs.length) % tabs.length;
    setActive(tabs[next].id);
    tabRefs.current[next]?.focus();
  }

  return (
    <div>
      <div role="tablist" aria-labelledby={labelledBy} className="mb-6 flex gap-1 overflow-x-auto rounded-xl border border-white/70 bg-white/45 p-1 backdrop-blur-md sm:w-fit">
        {tabs.map((tab, index) => {
          const selected = tab.id === active;
          return (
            <button
              key={tab.id}
              ref={(element) => {
                tabRefs.current[index] = element;
              }}
              type="button"
              role="tab"
              id={`tab-${tab.id}`}
              aria-selected={selected}
              aria-controls={`panel-${tab.id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => setActive(tab.id)}
              onKeyDown={(event) => {
                if (event.key === "ArrowRight") focusTab(index + 1);
                if (event.key === "ArrowLeft") focusTab(index - 1);
                if (event.key === "Home") { event.preventDefault(); focusTab(0); }
                if (event.key === "End") { event.preventDefault(); focusTab(tabs.length - 1); }
              }}
              className={cn(
                "h-10 shrink-0 rounded-lg px-4 text-sm font-semibold whitespace-nowrap transition",
                selected ? "bg-white text-ink-900 shadow-card" : "text-ink-600 hover:text-ink-900",
              )}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
      {tabs.map((tab) => (
        <div key={tab.id} role="tabpanel" id={`panel-${tab.id}`} aria-labelledby={`tab-${tab.id}`} hidden={tab.id !== active}>
          {tab.panel}
        </div>
      ))}
    </div>
  );
}
