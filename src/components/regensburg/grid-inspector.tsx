"use client";

import { useRef, useState, type PointerEvent } from "react";

import type { Frame } from "@/lib/geo-projection";
import { cellPoint } from "@/lib/rent-grid";

interface Placed {
  x: number;
  y: number;
  rent: number;
  flats: number;
}

const EUR2 = new Intl.NumberFormat("de-DE", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * Reads out the square under the pointer. The cell values are a separate
 * chunk that loads on first contact, so nobody pays for them by just
 * looking at the picture.
 */
export function GridInspector({ frame, size }: { frame: Frame; size: number }) {
  const cells = useRef<Promise<Placed[]> | null>(null);
  const [active, setActive] = useState<Placed | null>(null);

  const load = () =>
    (cells.current ??= import("@/lib/data/regensburg.json").then(({ default: data }) =>
      data.cells.map(([col, row, rent, flats]) => {
        const [x, y] = cellPoint(frame, data.origin, { col, row });
        return { x, y, rent, flats };
      }),
    ));

  const inspect = async (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const px = ((event.clientX - box.left) / box.width) * frame.width;
    const py = ((event.clientY - box.top) / box.height) * frame.height;
    let best: Placed | null = null;
    // A little tolerance around a square, so gaps don't make it flicker.
    let bestDistance = size * 2;
    for (const cell of await load()) {
      const distance = Math.hypot(cell.x - px, cell.y - py);
      if (distance < bestDistance) {
        best = cell;
        bestDistance = distance;
      }
    }
    setActive(best);
  };

  return (
    <div
      className="absolute inset-0 touch-pan-y"
      onPointerEnter={load}
      onPointerMove={inspect}
      onPointerDown={inspect}
      onPointerLeave={() => setActive(null)}
      aria-hidden
    >
      {active && (
        <>
          <span
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-[2px] ring-2 ring-foreground"
            style={{
              left: `${(active.x / frame.width) * 100}%`,
              top: `${(active.y / frame.height) * 100}%`,
              width: `${(size / frame.width) * 100}%`,
              aspectRatio: "1",
            }}
          />
          <span
            className="glass-strong pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-[calc(100%+14px)] rounded-xl border border-border px-3 py-2 text-center shadow-lg"
            style={{
              left: `${Math.min(86, Math.max(14, (active.x / frame.width) * 100))}%`,
              top: `${(active.y / frame.height) * 100}%`,
            }}
          >
            <span className="block font-mono text-base font-medium whitespace-nowrap tabular-nums">
              {EUR2.format(active.rent)} €/m²
            </span>
            <span className="block text-[11px] whitespace-nowrap text-muted-foreground">
              {active.flats} vermietete Wohnungen
            </span>
          </span>
        </>
      )}
    </div>
  );
}
