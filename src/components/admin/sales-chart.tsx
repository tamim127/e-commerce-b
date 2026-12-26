"use client";

import { useId } from "react";
import { toBengaliDigits } from "@/lib/format";
import { useAdminI18n } from "./admin-i18n";

export interface TrendPoint {
  date: string;
  orders: number;
  revenue: number;
}

const W = 720;
const H = 220;
const PAD = { top: 12, right: 36, bottom: 28, left: 56 };

function niceMax(v: number): number {
  if (v <= 0) return 1;
  const mag = 10 ** Math.floor(Math.log10(v));
  const n = v / mag;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
  return step * mag;
}

/**
 * Dependency-free SVG chart: net revenue bars per Asia/Dhaka day (left scale) and an orders line (right scale). A visually hidden table carries the same data
 * for screen readers and keyboard users.
 */
export function SalesChart({ points }: { points: TrendPoint[] }) {
  const titleId = useId();
  const { pick, count, taka, locale } = useAdminI18n();
  const shortDate = (d: string) => {
    const label = `${Number(d.slice(8, 10))}/${Number(d.slice(5, 7))}`;
    return locale === "en" ? label : toBengaliDigits(label);
  };
  const max =niceMax(Math.max(0, ...points.map((p) => p.revenue)));
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const slot = innerW / Math.max(1, points.length);
  const barW = Math.max(2, Math.min(28, slot * 0.7));
  const labelEvery = Math.ceil(points.length / 8);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * max);
  const maxOrders = Math.max(1, ...points.map((p) => p.orders));
  const orderTicks = maxOrders <= 4 ? Array.from({ length: maxOrders + 1 }, (_, i) => i) : [0, 0.5, 1].map((f) => Math.round(f * maxOrders));
  const cx = (i: number) => PAD.left + i * slot + slot / 2;
  const oy = (n: number) => PAD.top + innerH - (n / maxOrders) * innerH;
  const line = points.map((p, i) => `${cx(i).toFixed(1)},${oy(p.orders).toFixed(1)}`).join(" ");

  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-labelledby={titleId}>
        <title id={titleId}>{pick("দৈনিক নিট আয় ও অর্ডারের চার্ট", "Daily net revenue and orders chart")}</title>
        {ticks.map((t) => {
          const y = PAD.top + innerH - (t / max) * innerH;
          return (
            <g key={t}>
              <line x1={PAD.left} x2={W - PAD.right} y1={y} y2={y} stroke="var(--color-ink-200)" strokeDasharray={t === 0 ? undefined : "3 4"} />
              <text x={PAD.left - 8} y={y + 4} textAnchor="end" fontSize="11" fill="var(--color-ink-500)">
                {taka(t)}
              </text>
            </g>
          );
        })}
        {points.map((p, i) => {
          const h = (p.revenue / max) * innerH;
          const x = PAD.left + i * slot + (slot - barW) / 2;
          return (
            <g key={p.date}>
              <rect x={x} y={PAD.top + innerH - h} width={barW} height={Math.max(0, h)} rx={2} fill="var(--color-brand-500)">
                <title>{pick(`${shortDate(p.date)}: ${taka(p.revenue)}, ${count(p.orders)}টি অর্ডার`, `${shortDate(p.date)}: ${taka(p.revenue)}, ${count(p.orders)} orders`)}</title>
              </rect>
              {i % labelEvery === 0 || i === points.length - 1 ? (
                <text x={x + barW / 2} y={H - 8} textAnchor="middle" fontSize="11" fill="var(--color-ink-500)">
                  {shortDate(p.date)}
                </text>
              ) : null}
            </g>
          );
        })}
        {orderTicks.map((t) => (
          <text key={`o${t}`} x={W - PAD.right + 6} y={oy(t) + 4} fontSize="11" fill="var(--color-amber-700, #b45309)">
            {count(t)}
          </text>
        ))}
        <polyline points={line} fill="none" stroke="var(--color-amber-600, #d97706)" strokeWidth={2} strokeLinejoin="round" />
        {points.map((p, i) =>
          p.orders > 0 ? <circle key={`c${p.date}`} cx={cx(i)} cy={oy(p.orders)} r={2.5} fill="var(--color-amber-600, #d97706)" /> : null,
        )}
      </svg>
      <div className="mt-2 flex flex-wrap gap-4 text-xs text-ink-600" aria-hidden>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-3 rounded-sm bg-brand-500" /> {pick("নিট আয় (বাম স্কেল)", "Net revenue (left scale)")}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0.5 w-4 bg-amber-600" /> {pick("অর্ডার (ডান স্কেল)", "Orders (right scale)")}
        </span>
      </div>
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
