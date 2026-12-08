"use client";

import { motion, useInView } from "motion/react";
import { useRef } from "react";

const EASE = [0.16, 1, 0.3, 1] as const;

/** Two amounts as bars from zero, the old one faded. */
export function BeforeAfter({
  label,
  before,
  after,
}: {
  label: string;
  before: { value: number; text: string };
  after: { value: number; text: string };
}) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.6 });
  const max = Math.max(before.value, after.value);
  return (
    <div ref={ref} role="img" aria-label={`${label}: vorher ${before.text}, jetzt ${after.text}`}>
      {[
        { ...before, name: "vorher", className: "bg-foreground/20" },
        { ...after, name: "jetzt", className: "bg-ember" },
      ].map((row, i) => (
        <div key={row.name} className="mt-2 grid grid-cols-[3.5rem_minmax(0,1fr)] items-center gap-3 text-xs">
          <span className="text-muted-foreground">{row.name}</span>
          <span className="flex items-center gap-2.5">
            <motion.span
              className={`h-3 min-w-1 rounded-full ${row.className}`}
              initial={{ width: "0%" }}
              animate={inView ? { width: `${(row.value / max) * 82}%` } : undefined}
              transition={{ duration: 1, ease: EASE, delay: 0.1 + i * 0.25 }}
            />
            <span className="font-mono whitespace-nowrap tabular-nums">{row.text}</span>
          </span>
        </div>
      ))}
    </div>
  );
}

/**
 * Lighthouse performance on the phone profile, live site, same Mac: before
 * and after the changes of 7 December 2026. "Before" for the landing page
 * and all "after" values are medians of three runs.
 */
const SCORES = [
  { page: "Startseite", before: 84, after: 100 },
  { page: "Karte", before: 63, after: 95 },
];

export function MetricBars() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.4 });
  return (
    <div ref={ref}>
      <p className="text-sm font-semibold">Lighthouse, Performance auf dem Handy</p>
      <div className="mt-6 grid gap-7">
        {SCORES.map(({ page, before, after }, i) => (
          <div key={page}>
            <div className="flex items-baseline justify-between">
              <span className="text-sm">{page}</span>
              <span className="font-mono tabular-nums">
                <span className="text-sm text-muted-foreground">{before} → </span>
                <span className="text-2xl font-medium">{after}</span>
              </span>
            </div>
            <div className="relative mt-2 h-3 overflow-hidden rounded-full bg-foreground/[0.06]" aria-hidden>
              <motion.div
                className="absolute inset-y-0 left-0 rounded-full bg-ember"
                initial={{ width: `${before}%` }}
                animate={inView ? { width: `${after}%` } : undefined}
                transition={{ duration: 1.3, ease: EASE, delay: 0.3 + i * 0.2 }}
              />
              <div className="absolute inset-y-0 w-0.5 bg-background" style={{ left: `${before}%` }} />
            </div>
          </div>
        ))}
      </div>
      <p className="mt-7 border-t border-border pt-5 text-xs text-pretty text-muted-foreground">
        Live-Seite am 7. Dezember 2026, vor und nach dem Umbau, vom selben Mac gemessen.
        Barrierefreiheit, Best Practices und SEO liegen auf allen geprüften Seiten bei 100.
      </p>
    </div>
  );
}
