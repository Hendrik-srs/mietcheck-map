import { RENT_STOPS } from "@/lib/rent-color";

/**
 * Brand mark: a 3×3 choropleth whose tiles climb the rent ramp diagonally.
 * The logo is literally the product's colour scale — same stops as the map.
 */
const RAMP = RENT_STOPS.map(([, color]) => color);

export function Logo({ className = "size-7" }: { className?: string }) {
  const tile = (row: number, col: number) => RAMP[Math.min(RAMP.length - 1, row + col)];
  return (
    <svg viewBox="0 0 28 28" className={className} aria-hidden>
      <rect width="28" height="28" rx="8" className="fill-foreground" />
      {[0, 1, 2].map((row) =>
        [0, 1, 2].map((col) => (
          <rect
            key={`${row}-${col}`}
            x={5 + col * 6.4}
            y={5 + row * 6.4}
            width="5.2"
            height="5.2"
            rx="1.4"
            fill={tile(row, col)}
          />
        )),
      )}
    </svg>
  );
}
