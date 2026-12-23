"use client";

import { useId } from "react";
import { count, taka } from "@/lib/admin/format";
import { toBengaliDigits } from "@/lib/format";

export interface TrendPoint {
  date: string;
  orders: number;
  revenue: number;
}

const W = 720;
const H = 220;
const PAD = { top: 12, right: 12, bottom: 28, left: 56 };

function niceMax(v: number): number {
  if (v <= 0) return 1;
  const mag = 10 ** Math.floor(Math.log10(v));
  const n = v / mag;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
  return step * mag;
}

const shortDate = (d: string) => toBengaliDigits(`${Number(d.slice(8, 10))}/${Number(d.slice(5, 7))}`);

/**
 * Dependency-free SVG chart: revenue bars per Asia/Dhaka day. A visually hidden table carries the same data
 * for screen readers and keyboard users.
 */
export function SalesChart({ points }: { points: TrendPoint[] }) {
  const titleId = useId();
  const max = niceMax(Math.max(0, ...points.map((p) => p.revenue)));
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const slot = innerW / Math.max(1, points.length);
  const barW = Math.max(2, Math.min(28, slot * 0.7));
  const labelEvery = Math.ceil(points.length / 8);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * max);

  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-labelledby={titleId}>
        <title id={titleId}>দৈনিক নিট আয়ের চার্ট</title>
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
                <title>{`${shortDate(p.date)}: ${taka(p.revenue)}, ${count(p.orders)}টি অর্ডার`}</title>
              </rect>
              {i % labelEvery === 0 || i === points.length - 1 ? (
                <text x={x + barW / 2} y={H - 8} textAnchor="middle" fontSize="11" fill="var(--color-ink-500)">
                  {shortDate(p.date)}
                </text>
              ) : null}
            </g>
          );
        })}
      </svg>
      <figcaption className="sr-only">
        <table>
          <caption>দৈনিক অর্ডার ও নিট আয়</caption>
          <thead>
            <tr>
              <th scope="col">তারিখ</th>
              <th scope="col">অর্ডার</th>
              <th scope="col">নিট আয়</th>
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
