"use client";

import { motion, useInView } from "motion/react";
import { useRef } from "react";

const EUR2 = new Intl.NumberFormat("de-DE", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const EASE = [0.16, 1, 0.3, 1] as const;

export interface RentLevel {
  label: string;
  value: number;
  year: number;
  /** Which flats the figure covers. */
  covers: string;
  source: string;
  color: string;
}

/**
 * Three official averages for the same city as bars from zero, so their
 * lengths compare honestly. The hatched end of each bar is the step up from
 * the one before.
 */
export function RentLevels({ levels }: { levels: RentLevel[] }) {
  const ref = useRef<HTMLOListElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.3 });
  const max = Math.max(...levels.map((l) => l.value));

  return (
    <ol ref={ref} className="grid gap-9">
      {levels.map((level, i) => {
        const before = levels[i - 1]?.value ?? 0;
        const share = (level.value / max) * 100;
        return (
          <li key={level.label}>
            <div className="flex items-baseline justify-between gap-4">
              <p className="font-semibold">
                {level.label}{" "}
                <span className="font-mono text-xs font-normal text-muted-foreground">{level.year}</span>
              </p>
              <p className="font-mono text-2xl font-medium whitespace-nowrap tabular-nums">
                {EUR2.format(level.value)}
                <span className="ml-1 text-sm font-normal text-muted-foreground">€/m²</span>
              </p>
            </div>
            <div className="mt-2.5 h-4 overflow-hidden rounded-full bg-foreground/[0.05]">
              <motion.div
                className="relative h-full overflow-hidden rounded-full"
                style={{ background: level.color }}
                initial={{ width: "0%" }}
                animate={inView ? { width: `${share}%` } : undefined}
                transition={{ duration: 1.2, ease: EASE, delay: 0.15 + i * 0.35 }}
              >
                {i > 0 && (
                  <span
                    className="absolute inset-y-0 right-0 bg-[repeating-linear-gradient(115deg,transparent_0_5px,rgb(0_0_0/0.16)_5px_7px)]"
                    style={{ width: `${((level.value - before) / level.value) * 100}%` }}
                  />
                )}
              </motion.div>
            </div>
            <p className="mt-2 text-sm text-pretty text-muted-foreground">
              {level.covers}{" "}
              <span className="text-xs">
                {i > 0 && (
                  <span className="font-mono text-foreground">
                    +{EUR2.format(level.value - before)} €{" · "}
                  </span>
                )}
                {level.source}
              </span>
            </p>
          </li>
        );
      })}
    </ol>
  );
}
