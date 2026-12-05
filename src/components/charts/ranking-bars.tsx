"use client";

import Link from "next/link";
import { motion, useInView } from "motion/react";
import { useRef } from "react";

import { rentToColor } from "@/lib/rent-color";
import type { RankedDistrict } from "@/lib/timeline";
import { bezirkSlugForName } from "@/lib/slugs";

const EUR2 = new Intl.NumberFormat("de-DE", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * Districts ranked by current median. Each bar grows to its value in the
 * map's own colour; a hairline marks where the district stood in the first
 * year, so the length between the two is the increase.
 */
export function RankingBars({
  ranking,
  baseline,
  firstYear,
  max = 22,
  highlightId,
}: {
  ranking: RankedDistrict[];
  /** districtId → value in the first year */
  baseline: Record<string, number>;
  firstYear: number;
  max?: number;
  highlightId?: string;
}) {
  const ref = useRef<HTMLOListElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.2 });

  return (
    <ol ref={ref} className="grid gap-1">
      {ranking.map((d, i) => {
        const slug = bezirkSlugForName(d.name);
        const base = baseline[d.id];
        const isHighlight = highlightId === d.id;
        const row = (
          <div
            className={`group grid grid-cols-[1.5rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 rounded-lg px-2 py-1.5 text-sm transition-colors ${
              isHighlight ? "bg-ember-soft ring-1 ring-ember/30" : "hover:bg-foreground/[0.04]"
            }`}
          >
            <span className="font-mono text-xs text-muted-foreground tabular-nums">{d.rank}</span>
            <span className={`truncate ${isHighlight ? "font-semibold" : "font-medium"}`}>{d.name}</span>
            <span className="flex items-baseline justify-end gap-2 text-right font-mono tabular-nums">
              <span className="font-medium">{EUR2.format(d.value)}</span>
              {d.change != null && (
                <span className="w-11 text-xs text-ember">+{Math.round(d.change)} %</span>
              )}
            </span>
            <span className="relative col-span-2 col-start-2 h-2 rounded-full bg-foreground/[0.06]">
              <motion.span
                className="absolute inset-y-0 left-0 rounded-full"
                style={{ background: rentToColor(d.value) }}
                initial={{ width: "0%" }}
                animate={inView ? { width: `${(d.value / max) * 100}%` } : undefined}
                transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1], delay: 0.15 + i * 0.05 }}
              />
              {base != null && (
                <motion.span
                  className="absolute inset-y-[-3px] w-0.5 rounded-full bg-foreground/70"
                  style={{ left: `${(base / max) * 100}%` }}
                  initial={{ opacity: 0 }}
                  animate={inView ? { opacity: 1 } : undefined}
                  transition={{ delay: 1 + i * 0.05 }}
                  title={`${firstYear}: ${EUR2.format(base)} €/m²`}
                />
              )}
            </span>
          </div>
        );
        return (
          <li key={d.id}>
            {slug ? (
              <Link href={`/bezirk/${slug}`} className="block rounded-lg focus-visible:outline-2 focus-visible:outline-ember">
                {row}
              </Link>
            ) : (
              row
            )}
          </li>
        );
      })}
    </ol>
  );
}
