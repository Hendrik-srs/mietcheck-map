"use client";

import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { Check, Loader2 } from "lucide-react";

/**
 * Shown while the server action runs. The steps are the ones the action
 * really performs, in order; their timing is paced for reading rather than
 * reported live, since the whole check takes about a second.
 */
const STEPS = [
  "Adresse verorten",
  "Bezirk und Ortsteil bestimmen (PostGIS)",
  "Amtliche Wohnlage nachschlagen",
  "Mietspiegel-Zeile finden",
  "Mit dem Markt vergleichen",
];

export function CheckProgress() {
  const [step, setStep] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(
      () => setStep((s) => Math.min(STEPS.length - 1, s + 1)),
      380,
    );
    return () => window.clearInterval(timer);
  }, []);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="glass absolute inset-0 z-30 flex items-center justify-center p-6"
      role="status"
      aria-live="polite"
    >
      <ol className="grid w-full max-w-xs gap-3">
        {STEPS.map((label, i) => {
          const done = i < step;
          const current = i === step;
          return (
            <motion.li
              key={label}
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: i <= step ? 1 : 0.35, x: 0 }}
              transition={{ delay: i * 0.05 }}
              className="flex items-center gap-3 text-sm"
            >
              <span
                className={`inline-flex size-6 shrink-0 items-center justify-center rounded-full transition-colors ${
                  done ? "bg-positive text-background" : current ? "bg-ember-soft text-ember" : "bg-muted"
                }`}
              >
                {done ? (
                  <Check className="size-3.5" />
                ) : current ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : null}
              </span>
              <span className={current ? "font-medium" : ""}>{label}</span>
            </motion.li>
          );
        })}
      </ol>
    </motion.div>
  );
}
