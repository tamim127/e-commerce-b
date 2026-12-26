"use client";

import { useId, useRef, useState, type PointerEvent } from "react";
import { toBengaliDigits } from "@/lib/format";
import { useAdminI18n } from "../admin-i18n";

export interface TrendPoint {
  date: string;
  orders: number;
  revenue: number;
}

export type TrendMetric = "revenue" | "orders";

const W = 760;
const H = 300;
const PAD = { top: 16, right: 12, bottom: 30, left: 60 };

function niceMax(v: number): number {
  if (v <= 0) return 1;
  const mag = 10 ** Math.floor(Math.log10(v));
  const n = v / mag;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
  return step * mag;
}

/**
 * One measure on one axis (revenue OR orders, chosen by the caller): a 2px line over a soft area, a crosshair
 * that snaps to the nearest day with a tooltip, and a visually hidden table with the same numbers.
 */
export function TrendChart({ points, metric }: { points: TrendPoint[]; metric: TrendMetric }) {
  const titleId = useId();
  const gradId = useId().replace(/:/g, "");
  const svgRef = useRef<SVGSVGElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const { pick, count, taka, locale } = useAdminI18n();

  const value = (p: TrendPoint) => (metric === "revenue" ? p.revenue : p.orders);
  const fmt = (n: number) => (metric === "revenue" ? taka(n) : count(n));
  const shortDate = (d: string) => {
    const date = new Date(`${d}T00:00:00+06:00`);
    const label = date.toLocaleDateString(locale === "en" ? "en-GB" : "bn-BD", { day: "numeric", month: "short", timeZone: "Asia/Dhaka" });
    return locale === "en" ? label : toBengaliDigits(label);
  };

  const max = niceMax(Math.max(0, ...points.map(value)));
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const step = points.length > 1 ? innerW / (points.length - 1) : 0;
  const x = (i: number) => PAD.left + (points.length > 1 ? i * step : innerW / 2);
  const y = (v: number) => PAD.top + innerH - (v / max) * innerH;
  const line = points.map((p, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(value(p)).toFixed(1)}`).join(" ");
  const area = points.length ? `${line} L${x(points.length - 1).toFixed(1)},${PAD.top + innerH} L${x(0).toFixed(1)},${PAD.top + innerH} Z` : "";
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * max);
  const labelEvery = Math.max(1, Math.ceil(points.length / 7));

  function onMove(e: PointerEvent<SVGSVGElement>) {
    const box = svgRef.current?.getBoundingClientRect();
    if (!box || points.length === 0) return;
    const px = ((e.clientX - box.left) / box.width) * W;
    const i = step > 0 ? Math.round((px - PAD.left) / step) : 0;
    setHover(Math.max(0, Math.min(points.length - 1, i)));
  }

  const hp = hover !== null ? points[hover] : null;
  const label = metric === "revenue" ? pick("নিট আয়", "Net revenue") : pick("অর্ডার", "Orders");

  return (
    <figure className="relative">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full touch-none select-none"
        role="img"
        aria-labelledby={titleId}
        onPointerMove={onMove}
        onPointerLeave={() => setHover(null)}
      >
        <title id={titleId}>{pick(`দৈনিক ${label}`, `Daily ${label.toLowerCase()}`)}</title>
        <defs>
          <linearGradient id={gradId} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="var(--color-brand-500)" stopOpacity="0.22" />
            <stop offset="100%" stopColor="var(--color-brand-500)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} stroke="var(--color-ink-200)" strokeDasharray={t === 0 ? undefined : "2 6"} strokeOpacity={t === 0 ? 1 : 0.8} />
            <text x={PAD.left - 10} y={y(t) + 4} textAnchor="end" fontSize="11" fill="var(--color-ink-400)">
              {fmt(t)}
            </text>
          </g>
        ))}
        {points.map((p, i) =>
          i % labelEvery === 0 || i === points.length - 1 ? (
            <text key={p.date} x={x(i)} y={H - 8} textAnchor={i === 0 ? "start" : i === points.length - 1 ? "end" : "middle"} fontSize="11" fill="var(--color-ink-400)">
              {shortDate(p.date)}
            </text>
          ) : null,
        )}
        <path d={area} fill={`url(#${gradId})`} />
        <path d={line} fill="none" stroke="var(--color-brand-600)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {hp && hover !== null ? (
          <g pointerEvents="none">
            <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={PAD.top + innerH} stroke="var(--color-ink-300)" strokeWidth={1} />
            <circle cx={x(hover)} cy={y(value(hp))} r={5} fill="var(--color-brand-600)" stroke="#fff" strokeWidth={2} />
          </g>
        ) : null}
      </svg>
      {hp && hover !== null ? (
        <div
          className="pointer-events-none absolute top-2 z-10 min-w-36 -translate-x-1/2 rounded-xl border border-ink-100 bg-white/95 px-3 py-2 text-xs shadow-float backdrop-blur"
          style={{ left: `${Math.min(88, Math.max(12, (x(hover) / W) * 100))}%` }}
        >
          <p className="font-medium text-ink-500">{shortDate(hp.date)}</p>
          <p className="mt-0.5 text-sm font-semibold text-ink-900 tabular-nums">{fmt(value(hp))}</p>
          <p className="text-ink-500 tabular-nums">
            {metric === "revenue"
              ? pick(`${count(hp.orders)}টি অর্ডার`, `${count(hp.orders)} orders`)
              : pick(`নিট আয় ${taka(hp.revenue)}`, `Net revenue ${taka(hp.revenue)}`)}
          </p>
        </div>
      ) : null}
      <figcaption className="sr-only">
        <table>
          <caption>{pick("দৈনিক অর্ডার ও নিট আয়", "Daily orders and net revenue")}</caption>
          <thead>
            <tr>
              <th scope="col">{pick("তারিখ", "Date")}</th>
              <th scope="col">{pick("অর্ডার", "Orders")}</th>
              <th scope="col">{pick("নিট আয়", "Net revenue")}</th>
            </tr>
          </thead>
          <tbody>
            {points.map((p) => (
              <tr key={p.date}>
                <td>{p.date}</td>
                <td>{count(p.orders)}</td>
                <td>{taka(p.revenue)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </figcaption>
    </figure>
  );
}

/** Tiny trend line for a KPI tile (decorative; the tile states the number). */
export function Sparkline({ values, className }: { values: number[]; className?: string }) {
  const gradId = useId().replace(/:/g, "");
  if (values.length < 2) return null;
  const w = 120;
  const h = 36;
  const max = Math.max(1, ...values);
  const sx = w / (values.length - 1);
  const pts = values.map((v, i) => `${(i * sx).toFixed(1)},${(h - 2 - (v / max) * (h - 6)).toFixed(1)}`);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className={className} aria-hidden preserveAspectRatio="none">
      <defs>
        <linearGradient id={gradId} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="var(--color-brand-500)" stopOpacity="0.25" />
          <stop offset="100%" stopColor="var(--color-brand-500)" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`M${pts.join(" L")} L${w},${h} L0,${h} Z`} fill={`url(#${gradId})`} />
      <path d={`M${pts.join(" L")}`} fill="none" stroke="var(--color-brand-600)" strokeWidth={1.75} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
