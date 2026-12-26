"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, Minus, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAdminI18n } from "../admin-i18n";
import { Sparkline } from "./trend-chart";

/** Change against the previous period: arrow + signed percent; "no comparison" when there is no base. */
export function DeltaBadge({ change, invert = false }: { change: number | null; invert?: boolean }) {
  const { pick, digits } = useAdminI18n();
  if (change === null) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-ink-100 px-2 py-0.5 text-[11px] font-medium text-ink-500">
        <Minus className="size-3" aria-hidden /> {pick("তুলনা নেই", "No comparison")}
      </span>
    );
  }
  const up = change > 0;
  const flat = change === 0;
  const good = flat ? null : invert ? !up : up;
  const Icon = flat ? Minus : up ? ArrowUpRight : ArrowDownRight;
  const text = `${up ? "+" : ""}${digits(change.toFixed(1).replace(/\.0$/, ""))}%`;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums",
        good === null ? "bg-ink-100 text-ink-600" : good ? "bg-brand-50 text-brand-700" : "bg-rose-50 text-rose-700",
      )}
    >
      <Icon className="size-3.5" aria-hidden />
      <span>{text}</span>
      <span className="sr-only">{pick(" (আগের সময়ের তুলনায়)", " (vs previous period)")}</span>
    </span>
  );
}

export function KpiCard({
  icon: Icon,
  label,
  value,
  change,
  footnote,
  spark,
  href,
  accent = "brand",
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  change?: number | null;
  footnote?: ReactNode;
  spark?: number[];
  href?: string;
  accent?: "brand" | "promo" | "sky" | "violet";
}) {
  const accents = {
    brand: "bg-brand-50 text-brand-700 ring-brand-100",
    promo: "bg-promo-50 text-promo-700 ring-promo-100",
    sky: "bg-sky-50 text-sky-700 ring-sky-100",
    violet: "bg-violet-50 text-violet-700 ring-violet-100",
  } as const;
  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <span className={cn("grid size-10 place-items-center rounded-xl ring-1", accents[accent])}>
          <Icon className="size-5" aria-hidden />
        </span>
        {change !== undefined ? <DeltaBadge change={change} /> : null}
      </div>
      <p className="mt-4 text-[13px] font-medium text-ink-500">{label}</p>
      <div className="mt-1 flex items-end justify-between gap-3">
        <p className="text-[26px] leading-none font-bold tracking-tight text-ink-900 tabular-nums">{value}</p>
        {spark && spark.length > 1 ? <Sparkline values={spark} className="h-9 w-24 shrink-0" /> : null}
      </div>
      {footnote ? <p className="mt-3 border-t border-dashed border-ink-200 pt-2.5 text-xs text-ink-500">{footnote}</p> : null}
    </>
  );
  const cls =
    "group relative block overflow-hidden rounded-2xl border border-ink-200/60 bg-white p-5 shadow-[0_1px_2px_rgb(23_22_19/0.04),0_8px_24px_-16px_rgb(23_22_19/0.12)] transition";
  return href ? (
    <Link href={href} className={cn(cls, "outline-none hover:-translate-y-0.5 hover:shadow-card-hover focus-visible:ring-3 focus-visible:ring-ring/50")}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

/** Small pill switch (period, metric). */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
  tone = "light",
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
  label: string;
  tone?: "light" | "dark";
}) {
  return (
    <div role="radiogroup" aria-label={label} className={cn("inline-flex rounded-xl p-1", tone === "dark" ? "bg-white/10" : "bg-ink-100")}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.value)}
            className={cn(
              "rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition outline-none focus-visible:ring-2 focus-visible:ring-brand-400",
              tone === "dark"
                ? active
                  ? "bg-white text-ink-900 shadow-sm"
                  : "text-white/70 hover:text-white"
                : active
                  ? "bg-white text-ink-900 shadow-sm"
                  : "text-ink-500 hover:text-ink-800",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** Ranked horizontal bars in one hue; label and value are text, the bar only shows share of the largest. */
export function BarList({ rows, emptyText }: { rows: { key: string; label: ReactNode; value: number; display: string; sub?: string }[]; emptyText: string }) {
  if (rows.length === 0) return <p className="py-8 text-center text-sm text-ink-500">{emptyText}</p>;
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="space-y-3.5">
      {rows.map((r) => (
        <li key={r.key} title={`${typeof r.label === "string" ? r.label : ""} ${r.display}`.trim()}>
          <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate font-medium text-ink-800">{r.label}</span>
            <span className="shrink-0 tabular-nums">
              <span className="font-semibold text-ink-900">{r.display}</span>
              {r.sub ? <span className="ml-1.5 text-xs text-ink-500">{r.sub}</span> : null}
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-ink-100">
            <div className="h-full rounded-full bg-gradient-to-r from-brand-400 to-brand-600" style={{ width: `${Math.max(2, (r.value / max) * 100)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Clickable "to do" tile with a count. */
export function ActionTile({ icon: Icon, label, count, href, tone }: { icon: LucideIcon; label: string; count: string; href: string; tone: "amber" | "brand" | "rose" | "sky" | "violet" }) {
  const tones = {
    amber: "bg-amber-50 text-amber-700",
    brand: "bg-brand-50 text-brand-700",
    rose: "bg-rose-50 text-rose-700",
    sky: "bg-sky-50 text-sky-700",
    violet: "bg-violet-50 text-violet-700",
  } as const;
  return (
    <Link
      href={href}
      className="group flex items-center gap-3 rounded-xl border border-ink-200/60 bg-white px-3 py-2.5 outline-none transition hover:border-ink-300 hover:shadow-card focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <span className={cn("grid size-9 place-items-center rounded-lg", tones[tone])}>
        <Icon className="size-4" aria-hidden />
      </span>
      <span className="min-w-0 flex-1 truncate text-sm text-ink-700">{label}</span>
      <span className="text-base font-bold text-ink-900 tabular-nums">{count}</span>
      <ArrowUpRight className="size-4 text-ink-300 transition group-hover:text-ink-600" aria-hidden />
    </Link>
  );
}
