"use client";

import { motion, useInView } from "motion/react";
import { useRef, useState } from "react";

import type { RentTimeline } from "@/lib/timeline";

/**
 * All twelve districts over time, plus the city mean.
 *
 * Hand-drawn SVG rather than a chart library: the lines draw themselves on
 * scroll (pathLength), the hover state dims everything but one district,
 * and a year cursor reads off exact values — interactions a generic chart
 * component makes awkward. Scales are two linear functions; no D3 needed.
 */

const W = 760;
const M = { top: 18, right: 150, bottom: 30, left: 44 };
const Y_MIN = 4;
const Y_MAX = 22;

const EUR2 = new Intl.NumberFormat("de-DE", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function RentLinesChart({
  timeline,
  highlightId,
  annotations = [],
  height: H = 380,
}: {
  timeline: RentTimeline;
  /** Pre-selected district (district pages); others stay in the background. */
  highlightId?: string;
  /** Policy events marked on the time axis — context, not a causal claim. */
  annotations?: { year: number; label: string }[];
  /** viewBox height; taller where the chart shares a row with a long list. */
  height?: number;
}) {
  const ref = useRef<SVGSVGElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.3 });
  const [hovered, setHovered] = useState<string | null>(null);
  const [cursorYear, setCursorYear] = useState<number | null>(null);

  const { years, districts, cityMean } = timeline;
  const first = years[0];
  const last = years[years.length - 1];

  const x = (year: number) =>
    M.left + ((year - first) / (last - first)) * (W - M.left - M.right);
  const y = (value: number) =>
    M.top + (1 - (value - Y_MIN) / (Y_MAX - Y_MIN)) * (H - M.top - M.bottom);

  const lineFor = (values: Record<number, number>) =>
    years
      .filter((yr) => values[yr] != null)
      .map((yr, i) => `${i === 0 ? "M" : "L"}${x(yr).toFixed(1)},${y(values[yr]).toFixed(1)}`)
      .join("");

  const active = hovered ?? highlightId ?? null;

  /** End labels: Ø, the extremes and the active line, pushed apart vertically. */
  const labels = (() => {
    const sorted = [...districts].sort((a, b) => (b.values[last] ?? 0) - (a.values[last] ?? 0));
    const picks = new Map<string, { text: string; value: number; strong: boolean }>();
    picks.set("__mean", { text: "Ø Berlin", value: cityMean[last], strong: true });
    if (sorted[0]) picks.set(sorted[0].id, { text: sorted[0].name, value: sorted[0].values[last], strong: false });
    const tail = sorted[sorted.length - 1];
    if (tail) picks.set(tail.id, { text: tail.name, value: tail.values[last], strong: false });
    if (active && active !== "__mean") {
      const d = districts.find((dd) => dd.id === active);
      if (d) picks.set(d.id, { text: d.name, value: d.values[last], strong: true });
    }

    const list = [...picks.entries()]
      .map(([id, p]) => ({ id, ...p, y: y(p.value) }))
      .sort((a, b) => a.y - b.y);
    const GAP = 15;
    for (let i = 1; i < list.length; i++) {
      if (list[i].y - list[i - 1].y < GAP) list[i].y = list[i - 1].y + GAP;
    }
    return list;
  })();

  const onPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    const svg = ref.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const px = ((event.clientX - rect.left) / rect.width) * W;
    const ratio = (px - M.left) / (W - M.left - M.right);
    if (ratio < -0.04 || ratio > 1.04) {
      setCursorYear(null);
      return;
    }
    const yr = Math.round(first + Math.min(1, Math.max(0, ratio)) * (last - first));
    setCursorYear(yr);
  };

  const yTicks = [6, 10, 14, 18, 22];
  const activeDistrict = active ? districts.find((d) => d.id === active) : undefined;

  return (
    <div className="relative">
      <svg
        ref={ref}
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full touch-pan-y select-none"
        role="img"
        aria-label={`Angebotsmieten der zwölf Berliner Bezirke von ${first} bis ${last}. Durchschnitt ${EUR2.format(cityMean[first])} € auf ${EUR2.format(cityMean[last])} € pro Quadratmeter.`}
        onPointerMove={onPointerMove}
        onPointerLeave={() => {
          setCursorYear(null);
          setHovered(null);
        }}
      >
        {/* Grid */}
        {yTicks.map((v) => (
          <g key={v}>
            <line
              x1={M.left}
              x2={W - M.right}
              y1={y(v)}
              y2={y(v)}
              className="stroke-border"
              strokeDasharray="2 5"
            />
            <text
              x={M.left - 10}
              y={y(v)}
              dy="0.32em"
              textAnchor="end"
              className="fill-muted-foreground font-mono text-[11px]"
            >
              {v} €
            </text>
          </g>
        ))}
        {years
          .filter((yr) => yr === first || yr === last || yr % 2 === 0)
          .map((yr) => (
            <text
              key={yr}
              x={x(yr)}
              y={H - 8}
              textAnchor="middle"
              className="fill-muted-foreground font-mono text-[11px]"
            >
              {yr}
            </text>
          ))}

        {/* Event markers */}
        {annotations
          .filter((a) => a.year >= first && a.year <= last)
          .map((a) => (
            <motion.g
              key={a.year}
              initial={{ opacity: 0 }}
              animate={inView ? { opacity: 1 } : undefined}
              transition={{ delay: 1.8, duration: 0.6 }}
            >
              <line
                x1={x(a.year)}
                x2={x(a.year)}
                y1={M.top + 14}
                y2={H - M.bottom}
                className="stroke-foreground/25"
                strokeDasharray="1 4"
                strokeLinecap="round"
              />
              <text
                x={x(a.year)}
                y={M.top + 6}
                textAnchor="middle"
                className="fill-muted-foreground text-[10.5px] font-medium"
              >
                {a.label}
              </text>
            </motion.g>
          ))}

        {/* District lines */}
        {districts.map((d, i) => {
          const isActive = active === d.id;
          const dimmed = active != null && !isActive;
          return (
            <g key={d.id}>
              <motion.path
                d={lineFor(d.values)}
                fill="none"
                stroke="currentColor"
                className="text-foreground"
                strokeWidth={isActive ? 2.75 : 1.25}
                strokeLinecap="round"
                strokeLinejoin="round"
                initial={{ pathLength: 0, opacity: 0 }}
                animate={
                  inView
                    ? { pathLength: 1, opacity: isActive ? 1 : dimmed ? 0.1 : 0.22 }
                    : undefined
                }
                transition={{
                  pathLength: { duration: 1.6, ease: [0.65, 0, 0.35, 1], delay: 0.1 + i * 0.06 },
                  opacity: { duration: 0.3 },
                }}
              />
              {/* Fat invisible twin as hit area. */}
              <path
                d={lineFor(d.values)}
                fill="none"
                stroke="transparent"
                strokeWidth={12}
                onPointerEnter={() => setHovered(d.id)}
                onClick={() => setHovered(d.id)}
                className="cursor-pointer"
              />
            </g>
          );
        })}

        {/* City mean */}
        <motion.path
          d={lineFor(cityMean)}
          fill="none"
          stroke="var(--ember)"
          strokeWidth={3.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={{ pathLength: 0 }}
          animate={inView ? { pathLength: 1, opacity: active ? 0.55 : 1 } : undefined}
          transition={{ pathLength: { duration: 2, ease: [0.65, 0, 0.35, 1], delay: 0.5 } }}
          pointerEvents="none"
        />
        <motion.circle
          cx={x(last)}
          cy={y(cityMean[last])}
          r={5}
          fill="var(--ember)"
          stroke="var(--card)"
          strokeWidth={2}
          initial={{ scale: 0 }}
          animate={inView ? { scale: 1 } : undefined}
          transition={{ delay: 2.4, type: "spring", stiffness: 400, damping: 18 }}
          style={{ transformBox: "fill-box", transformOrigin: "center" }}
        />

        {/* End labels */}
        {labels.map((l) => (
          <motion.g
            key={l.id}
            initial={{ opacity: 0, x: -6 }}
            animate={inView ? { opacity: 1, x: 0 } : undefined}
            transition={{ delay: 2.2, duration: 0.6 }}
          >
            <text
              x={W - M.right + 12}
              y={l.y}
              dy="0.32em"
              className={`text-[12px] ${l.strong ? "fill-foreground font-semibold" : "fill-muted-foreground"}`}
            >
              {l.text.length > 16 ? `${l.text.slice(0, 15)}…` : l.text}
              <tspan className="fill-muted-foreground font-mono font-normal" dx="6">
                {EUR2.format(l.value)}
              </tspan>
            </text>
          </motion.g>
        ))}

        {/* Year cursor */}
        {cursorYear != null && (
          <g pointerEvents="none">
            <line
              x1={x(cursorYear)}
              x2={x(cursorYear)}
              y1={M.top}
              y2={H - M.bottom}
              className="stroke-foreground/30"
            />
            <circle
              cx={x(cursorYear)}
              cy={y(cityMean[cursorYear])}
              r={4.5}
              fill="var(--ember)"
              stroke="var(--card)"
              strokeWidth={2}
            />
            {activeDistrict?.values[cursorYear] != null && (
              <circle
                cx={x(cursorYear)}
                cy={y(activeDistrict.values[cursorYear])}
                r={4}
                fill="var(--foreground)"
                stroke="var(--card)"
                strokeWidth={2}
              />
            )}
          </g>
        )}
      </svg>

      {/* Cursor readout */}
      <div
        className={`pointer-events-none absolute top-0 left-12 rounded-lg border border-border bg-popover/95 px-3 py-2 text-xs shadow-md backdrop-blur transition-opacity duration-200 ${
          cursorYear != null ? "opacity-100" : "opacity-0"
        }`}
        aria-hidden
      >
        {cursorYear != null && (
          <>
            <p className="font-mono font-semibold tabular-nums">{cursorYear}</p>
            <p className="mt-0.5 tabular-nums">
              <span className="mr-1.5 inline-block size-2 rounded-full bg-ember" />Ø Berlin{" "}
              <span className="font-mono">{EUR2.format(cityMean[cursorYear])} €</span>
            </p>
            {activeDistrict?.values[cursorYear] != null && (
              <p className="tabular-nums">
                <span className="mr-1.5 inline-block size-2 rounded-full bg-foreground" />
                {activeDistrict.name}{" "}
                <span className="font-mono">{EUR2.format(activeDistrict.values[cursorYear])} €</span>
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
