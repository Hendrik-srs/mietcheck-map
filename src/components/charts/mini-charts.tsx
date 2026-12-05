import { rentToColor } from "@/lib/rent-color";
import type { ShapeSet } from "@/lib/svg-shapes";

/**
 * Small server-rendered SVG charts: no client JS, part of the first paint.
 */

/** Berlin with one district in its rent colour and the rest receding. */
export function DistrictMiniMap({
  shapes,
  highlightId,
  values,
  className = "",
}: {
  shapes: ShapeSet;
  highlightId?: string;
  /** districtId → value, for colouring (all districts when no highlight). */
  values: Record<string, number | undefined>;
  className?: string;
}) {
  return (
    <svg
      viewBox={`0 0 ${shapes.width} ${shapes.height.toFixed(0)}`}
      className={`h-auto w-full ${className}`}
      role="img"
      aria-label={
        highlightId
          ? `Lage von ${shapes.shapes.find((s) => s.id === highlightId)?.name} in Berlin`
          : "Karte der Berliner Bezirke"
      }
    >
      {shapes.shapes.map((s) => {
        const isHighlight = s.id === highlightId;
        const muted = highlightId != null && !isHighlight;
        return (
          <path
            key={s.id}
            d={s.d}
            fill={muted ? "currentColor" : rentToColor(values[s.id])}
            className={muted ? "text-foreground/[0.08]" : ""}
            stroke="var(--background)"
            strokeWidth={isHighlight ? 2.5 : 1.5}
            strokeLinejoin="round"
            fillRule="evenodd"
          />
        );
      })}
      {highlightId &&
        shapes.shapes
          .filter((s) => s.id === highlightId)
          .map((s) => (
            <path
              key="outline"
              d={s.d}
              fill="none"
              stroke="var(--foreground)"
              strokeWidth={2}
              strokeLinejoin="round"
              fillRule="evenodd"
            />
          ))}
    </svg>
  );
}

/** Tiny trend line; the last point is dotted in the value's colour. */
export function Sparkline({
  values,
  years,
  width = 120,
  height = 36,
  domain = [4, 22],
}: {
  values: Record<number, number>;
  years: number[];
  width?: number;
  height?: number;
  domain?: [number, number];
}) {
  const pts = years
    .filter((y) => values[y] != null)
    .map((y, i, arr) => {
      const x = (i / Math.max(1, arr.length - 1)) * (width - 6) + 3;
      const yy = height - 3 - ((values[y] - domain[0]) / (domain[1] - domain[0])) * (height - 6);
      return [x, yy] as const;
    });
  if (pts.length < 2) return null;
  const d = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");
  const area = `${d}L${pts[pts.length - 1][0].toFixed(1)},${height}L${pts[0][0].toFixed(1)},${height}Z`;
  const last = pts[pts.length - 1];
  const lastValue = values[years[years.length - 1]];
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="h-auto w-full overflow-visible" aria-hidden>
      <path d={area} className="fill-ember/10" />
      <path d={d} fill="none" stroke="var(--ember)" strokeWidth={1.75} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={last[0]} cy={last[1]} r={3.2} fill={rentToColor(lastValue)} stroke="var(--card)" strokeWidth={1.5} />
    </svg>
  );
}

/**
 * Three facts read off a yearly series: the steepest year, the only (or
 * largest) dip, and the compound annual rate. Computed, not written — so
 * they update with the data.
 */
export function TrendFacts({
  values,
  years,
  dipNote,
}: {
  values: Record<number, number>;
  years: number[];
  /** Optional context for a dip year, e.g. { 2020: "Mietendeckel" }. */
  dipNote?: Record<number, string>;
}) {
  const steps = years
    .slice(1)
    .filter((y) => values[y] != null && values[y - 1] != null)
    .map((y) => ({ year: y, pct: ((values[y] - values[y - 1]) / values[y - 1]) * 100 }));
  if (steps.length === 0) return null;
  const jump = steps.reduce((a, b) => (b.pct > a.pct ? b : a));
  const dip = steps.reduce((a, b) => (b.pct < a.pct ? b : a));
  const first = years[0];
  const last = years[years.length - 1];
  const cagr =
    values[first] && values[last]
      ? (Math.pow(values[last] / values[first], 1 / (last - first)) - 1) * 100
      : null;
  const fmt = (v: number) =>
    `${v > 0 ? "+" : "−"}${Math.abs(v).toLocaleString("de-DE", { maximumFractionDigits: 1, minimumFractionDigits: 1 })} %`;

  const facts = [
    { label: "Stärkster Sprung", value: fmt(jump.pct), note: `${jump.year - 1} → ${jump.year}` },
    dip.pct < 0
      ? {
          label: "Rückgang",
          value: fmt(dip.pct),
          note: `${dip.year - 1} → ${dip.year}${dipNote?.[dip.year] ? ` · ${dipNote[dip.year]}` : ""}`,
        }
      : { label: "Schwächstes Jahr", value: fmt(dip.pct), note: `${dip.year - 1} → ${dip.year}` },
    cagr != null ? { label: "Pro Jahr", value: fmt(cagr), note: `Ø ${first}–${last}` } : null,
  ].filter((f): f is { label: string; value: string; note: string } => f != null);

  return (
    <dl className="grid grid-cols-3 gap-3 border-t border-border/70 pt-4">
      {facts.map((f) => (
        <div key={f.label} className="min-w-0 px-1">
          <dt className="truncate text-[11px] text-muted-foreground">{f.label}</dt>
          <dd className="mt-0.5 font-mono text-lg font-medium tabular-nums">{f.value}</dd>
          <dd className="truncate text-[11px] text-muted-foreground">{f.note}</dd>
        </div>
      ))}
    </dl>
  );
}
