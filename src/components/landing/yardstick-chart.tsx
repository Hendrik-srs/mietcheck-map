"use client";

import { motion, useInView } from "motion/react";
import { useRef } from "react";

import type { MietspiegelExample } from "@/lib/data/mietspiegel-example";

const EUR2 = new Intl.NumberFormat("de-DE", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const WOHNLAGE_ADJ: Record<string, string> = {
  einfach: "Einfache",
  mittel: "Mittlere",
  gut: "Gute",
};

const AXIS = { min: 4, max: 18 };
const pct = (v: number) => ((v - AXIS.min) / (AXIS.max - AXIS.min)) * 100;

/**
 * The product's core insight in one picture: what the market asks and what
 * the Mietspiegel considers customary are two very different numbers for
 * the same flat. Both on one €/m² axis, so the gap is a physical distance.
 */
export function YardstickChart({
  example,
  marketMean,
  marketYear,
}: {
  example: MietspiegelExample;
  marketMean: number;
  marketYear: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.4 });
  const limit = example.median * 1.1;
  const factor = marketMean / example.median;
  const ease = [0.16, 1, 0.3, 1] as const;

  return (
    <div ref={ref} className="surface p-6 sm:p-8">
      {/* Mietspiegel row */}
      <div>
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-sm font-semibold">Mietspiegel 2024</p>
          <p className="font-mono text-sm tabular-nums">
            Ø {EUR2.format(example.median)} €
          </p>
        </div>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {WOHNLAGE_ADJ[example.wohnlage] ?? example.wohnlage} Wohnlage · Baujahr {example.baualterLabel} · {example.sizeSqmLabel}
        </p>
        <div className="relative mt-4 h-9">
          <div className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-border" />
          <motion.div
            className="absolute top-1/2 h-3 -translate-y-1/2 rounded-full bg-positive/25 ring-1 ring-positive/50"
            style={{ left: `${pct(example.lower)}%` }}
            initial={{ width: "0%" }}
            animate={inView ? { width: `${pct(example.upper) - pct(example.lower)}%` } : undefined}
            transition={{ duration: 1, ease, delay: 0.2 }}
          />
          <motion.div
            className="absolute top-0 h-9 w-0.5 -translate-x-1/2 rounded-full bg-positive"
            style={{ left: `${pct(example.median)}%` }}
            initial={{ opacity: 0, scaleY: 0 }}
            animate={inView ? { opacity: 1, scaleY: 1 } : undefined}
            transition={{ delay: 0.8, duration: 0.5 }}
          />
          <motion.div
            className="absolute top-0 h-9 w-0 -translate-x-1/2 border-l-2 border-dashed border-caution"
            style={{ left: `${pct(limit)}%` }}
            initial={{ opacity: 0 }}
            animate={inView ? { opacity: 1 } : undefined}
            transition={{ delay: 1.1, duration: 0.5 }}
          />
        </div>
        <div className="relative mt-1 h-4 text-[11px] text-muted-foreground">
          <span className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${pct(example.lower)}%` }}>
            {EUR2.format(example.lower)}
          </span>
          <span
            className="absolute -translate-x-1/2 whitespace-nowrap font-medium text-caution"
            style={{ left: `${pct(limit) + 6}%` }}
          >
            +10 % → {EUR2.format(limit)}
          </span>
        </div>
      </div>

      {/* Market row */}
      <div className="mt-8">
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-sm font-semibold">Angebotsmiete am Markt</p>
          <p className="font-mono text-sm tabular-nums text-ember">
            Ø {EUR2.format(marketMean)} €
          </p>
        </div>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Mittel der 12 Bezirks-Mediane · IBB {marketYear}
        </p>
        <div className="relative mt-4 h-9">
          <div className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-border" />
          <motion.div
            className="absolute top-1/2 h-0.5 -translate-y-1/2 bg-gradient-to-r from-caution to-ember"
            style={{ left: `${pct(limit)}%` }}
            initial={{ width: "0%" }}
            animate={inView ? { width: `${pct(marketMean) - pct(limit)}%` } : undefined}
            transition={{ duration: 1.2, ease, delay: 1.4 }}
          />
          <motion.div
            className="absolute top-1/2 size-5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ember ring-4 ring-ember-soft"
            style={{ left: `${pct(marketMean)}%` }}
            initial={{ scale: 0 }}
            animate={inView ? { scale: 1 } : undefined}
            transition={{ delay: 2.4, type: "spring", stiffness: 380, damping: 16 }}
          />
        </div>
      </div>

      {/* Axis */}
      <div className="mt-3 flex justify-between border-t border-border/70 pt-2 font-mono text-[10px] text-muted-foreground tabular-nums">
        {[4, 6, 8, 10, 12, 14, 16, 18].map((v) => (
          <span key={v}>{v} €</span>
        ))}
      </div>

      <motion.p
        className="mt-6 rounded-xl bg-ember-soft px-4 py-3 text-sm text-pretty"
        initial={{ opacity: 0, y: 8 }}
        animate={inView ? { opacity: 1, y: 0 } : undefined}
        transition={{ delay: 2.6, duration: 0.6 }}
      >
        Am Markt wird im Schnitt das{" "}
        <strong className="font-mono tabular-nums">
          {factor.toLocaleString("de-DE", { maximumFractionDigits: 1 })}-fache
        </strong>{" "}
        des Mietspiegel-Mittelwerts verlangt. Genau in dieser Lücke greift die
        Mietpreisbremse.
      </motion.p>
    </div>
  );
}
