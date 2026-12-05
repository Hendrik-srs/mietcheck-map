"use client";

import { useMemo } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceDot,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import type { RentHistoryPoint } from "@/lib/data/districts";

interface ChartDatum {
  year: number;
  median: number;
  sampleSize: number | null;
}

const EUR = new Intl.NumberFormat("de-DE", {
  style: "currency",
  currency: "EUR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const NUM = new Intl.NumberFormat("de-DE");

/**
 * Compact rent history for one district (map detail panel). The year the
 * map's timeline points at is marked, so the chart and the map always tell
 * the same moment.
 */
export function RentHistoryChart({
  history,
  highlightYear,
}: {
  history: RentHistoryPoint[];
  highlightYear?: number;
}) {
  const data: ChartDatum[] = useMemo(
    () =>
      history.map((p) => ({
        year: Number.parseInt(p.period_end.slice(0, 4), 10),
        median: p.value_median,
        sampleSize: p.sample_size,
      })),
    [history],
  );

  if (data.length < 2) return null;

  const first = data[0];
  const last = data[data.length - 1];
  const pctChange = ((last.median - first.median) / first.median) * 100;
  const highlighted = highlightYear != null ? data.find((d) => d.year === highlightYear) : undefined;

  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between text-xs">
        <span className="text-muted-foreground">
          Verlauf {first.year}–{last.year}
        </span>
        <span className="font-mono font-medium text-ember tabular-nums">
          {pctChange >= 0 ? "+" : ""}
          {pctChange.toFixed(0)} %
        </span>
      </div>
      <div className="h-36 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 6, right: 6, bottom: 0, left: 0 }}>
            <defs>
              <linearGradient id="rent-area" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--ember)" stopOpacity={0.35} />
                <stop offset="100%" stopColor="var(--ember)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="2 5" stroke="var(--border)" vertical={false} />
            <XAxis
              dataKey="year"
              type="number"
              domain={[first.year, last.year]}
              ticks={[first.year, Math.round((first.year + last.year) / 2), last.year]}
              tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
              tickLine={false}
              axisLine={false}
            />
            <YAxis
              tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
              tickFormatter={(v: number) => `${v} €`}
              tickLine={false}
              axisLine={false}
              width={38}
              domain={[(min: number) => Math.floor(min - 1), (max: number) => Math.ceil(max + 1)]}
              allowDecimals={false}
              tickCount={4}
            />
            <Tooltip
              cursor={{ strokeDasharray: "2 3", stroke: "var(--muted-foreground)" }}
              content={<RentTooltip />}
            />
            <Area
              type="monotone"
              dataKey="median"
              stroke="var(--ember)"
              strokeWidth={2.25}
              fill="url(#rent-area)"
              dot={false}
              activeDot={{ r: 4, fill: "var(--ember)", stroke: "var(--card)", strokeWidth: 2 }}
              animationDuration={900}
            />
            {highlighted && (
              <ReferenceDot
                x={highlighted.year}
                y={highlighted.median}
                r={5}
                fill="var(--foreground)"
                stroke="var(--card)"
                strokeWidth={2}
              />
            )}
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function RentTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload: ChartDatum }>;
}) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="rounded-lg border border-border bg-popover px-2.5 py-1.5 text-xs shadow-md">
      <div className="font-mono font-semibold">{d.year}</div>
      <div className="font-mono tabular-nums">{EUR.format(d.median)} / m²</div>
      {d.sampleSize != null && <div className="text-muted-foreground">n = {NUM.format(d.sampleSize)}</div>}
    </div>
  );
}
