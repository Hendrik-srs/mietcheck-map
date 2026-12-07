"use client";

import { useState } from "react";

const EUR2 = new Intl.NumberFormat("de-DE", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const W = 300;
const H = 120;
const PAD = { top: 10, right: 6, bottom: 18, left: 30 };

/**
 * Compact rent history of one district for the map's detail panel. The year
 * the timeline points at is marked, so chart and map always tell the same
 * moment; hovering reads out any other year.
 */
export function RentHistoryChart({
  values,
  highlightYear,
}: {
  /** year → €/m² */
  values: Record<number, number>;
  highlightYear: number;
}) {
  const [hovered, setHovered] = useState<number | null>(null);
  const years = Object.keys(values).map(Number).sort((a, b) => a - b);
  if (years.length < 2) return null;

  const first = years[0];
  const last = years[years.length - 1];
  const all = years.map((y) => values[y]);
  const lo = Math.floor(Math.min(...all) - 1);
  const hi = Math.ceil(Math.max(...all) + 1);
  const x = (year: number) => PAD.left + ((year - first) / (last - first)) * (W - PAD.left - PAD.right);
  const y = (v: number) => PAD.top + (1 - (v - lo) / (hi - lo)) * (H - PAD.top - PAD.bottom);

  const line = years.map((yr) => `${x(yr).toFixed(1)},${y(values[yr]).toFixed(1)}`).join(" ");
  const base = H - PAD.bottom;
  const shown = hovered ?? (values[highlightYear] != null ? highlightYear : last);
  const change = ((values[last] - values[first]) / values[first]) * 100;

  return (
    <figure>
      <figcaption className="mb-1 flex items-baseline justify-between text-xs">
        <span className="text-muted-foreground">
          <span className="font-mono text-foreground tabular-nums">
            {shown}: {EUR2.format(values[shown])} €
          </span>
        </span>
        <span className="font-mono font-medium text-ember tabular-nums">
          {change >= 0 ? "+" : "−"}
          {Math.abs(change).toFixed(0)} %
        </span>
      </figcaption>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full touch-pan-y overflow-visible"
        role="img"
        aria-label={`Angebotsmiete ${first}: ${EUR2.format(values[first])} €, ${last}: ${EUR2.format(values[last])} € pro Quadratmeter`}
        onPointerMove={(event) => {
          const box = event.currentTarget.getBoundingClientRect();
          const px = ((event.clientX - box.left) / box.width) * W;
          const share = (px - PAD.left) / (W - PAD.left - PAD.right);
          setHovered(Math.min(last, Math.max(first, Math.round(first + share * (last - first)))));
        }}
        onPointerLeave={() => setHovered(null)}
      >
        <defs>
          <linearGradient id="rent-area" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--ember)" stopOpacity={0.32} />
            <stop offset="100%" stopColor="var(--ember)" stopOpacity={0} />
          </linearGradient>
        </defs>
        {[lo, Math.round((lo + hi) / 2), hi].map((v) => (
          <g key={v}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(v)} y2={y(v)} className="stroke-border" strokeDasharray="2 5" />
            <text x={PAD.left - 6} y={y(v)} textAnchor="end" dominantBaseline="middle" className="fill-muted-foreground text-[10px]">
              {v} €
            </text>
          </g>
        ))}
        <polygon points={`${x(first)},${base} ${line} ${x(last)},${base}`} fill="url(#rent-area)" />
        <polyline points={line} fill="none" stroke="var(--ember)" strokeWidth={2.25} strokeLinejoin="round" strokeLinecap="round" />
        <line x1={x(shown)} x2={x(shown)} y1={y(values[shown])} y2={base} className="stroke-foreground/30" strokeDasharray="2 3" />
        <circle cx={x(shown)} cy={y(values[shown])} r={4.5} className="fill-foreground stroke-card" strokeWidth={2} />
        {[first, last].map((yr) => (
          <text key={yr} x={x(yr)} y={H - 4} textAnchor={yr === first ? "start" : "end"} className="fill-muted-foreground text-[10px]">
            {yr}
          </text>
        ))}
      </svg>
    </figure>
  );
}
