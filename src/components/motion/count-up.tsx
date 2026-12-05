"use client";

import { animate, useInView, useReducedMotion } from "motion/react";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";

/**
 * A number that counts up once it scrolls into view.
 *
 * The server renders the final value, so the figure is in the HTML for
 * crawlers and for anyone without JavaScript. On the client it is reset to
 * the start value before paint and animated from there — the DOM text is
 * written directly, so a 60 fps count doesn't re-render React 60 times.
 */
export function CountUp({
  value,
  from = 0,
  decimals = 0,
  duration = 1.8,
  className,
}: {
  value: number;
  from?: number;
  decimals?: number;
  duration?: number;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "0px 0px -8% 0px" });
  const reduce = useReducedMotion();
  const format = useMemo(
    () =>
      new Intl.NumberFormat("de-DE", {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      }),
    [decimals],
  );

  useLayoutEffect(() => {
    if (reduce || !ref.current) return;
    ref.current.textContent = format.format(from);
  }, [format, from, reduce]);

  useEffect(() => {
    if (!inView || reduce) return;
    const controls = animate(from, value, {
      duration,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (v) => {
        if (ref.current) ref.current.textContent = format.format(v);
      },
    });
    return () => controls.stop();
  }, [inView, reduce, from, value, duration, format]);

  return (
    <span ref={ref} className={className}>
      {format.format(value)}
    </span>
  );
}
