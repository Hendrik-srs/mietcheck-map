/**
 * Shared choropleth scale for rent medians.
 *
 * The interactive map (MapLibre) consumes RENT_STOPS directly inside a
 * paint expression; the server-rendered SVG maps have no MapLibre, so they
 * need the same interpolation in plain TypeScript. Keeping both in one
 * module is what guarantees the maps can't drift apart visually.
 *
 * Sequential cream -> amber -> crimson ramp. The domain deliberately spans
 * the whole IBB series (2012: 5.17 €/m² … 2025: 20.00 €/m²) rather than just
 * the latest year: with one fixed scale, the timeline animation is honest —
 * a district only gets darker because its rent actually rose, never because
 * the scale was re-fitted to a new year.
 */
export const RENT_STOPS: Array<[number, string]> = [
  [6, "#fdf1cf"],
  [9, "#fbd38a"],
  [12, "#f5a54a"],
  [15, "#e5672d"],
  [18, "#c13a28"],
  [21, "#6f1a2c"],
];

/** Fill for districts without any rent observation yet. */
export const RENT_NO_DATA_COLOR = "#cbd5e1";

export interface RentScale {
  min: number;
  max: number;
}

export const RENT_DOMAIN: RentScale = {
  min: RENT_STOPS[0][0],
  max: RENT_STOPS[RENT_STOPS.length - 1][0],
};

/**
 * Regensburg shows what sitting tenants paid in 2022, not asking rents, so
 * its values sit in a much narrower band. Same colours, own domain — and
 * every legend prints the numbers, so the two are never read as one scale.
 */
export const PAID_RENT_DOMAIN: RentScale = { min: 6, max: 13 };

/** The colour stops stretched over another domain. */
export function rentStopsOn(scale: RentScale): Array<[number, string]> {
  return RENT_STOPS.map(([value, color]) => [
    scale.min +
      ((value - RENT_DOMAIN.min) / (RENT_DOMAIN.max - RENT_DOMAIN.min)) * (scale.max - scale.min),
    color,
  ]);
}

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex([r, g, b]: [number, number, number]): string {
  return `#${((1 << 24) | (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b))
    .toString(16)
    .slice(1)}`;
}

/**
 * Linearly interpolates RENT_STOPS — the same behaviour as MapLibre's
 * ["interpolate", ["linear"], ...] expression, so both maps agree.
 * Values outside the stop range clamp to the first/last colour.
 */
export function rentToColor(
  value: number | null | undefined,
  scale: RentScale = RENT_DOMAIN,
): string {
  if (typeof value !== "number" || Number.isNaN(value)) return RENT_NO_DATA_COLOR;

  const stops = scale === RENT_DOMAIN ? RENT_STOPS : rentStopsOn(scale);
  const first = stops[0];
  const last = stops[stops.length - 1];
  if (value <= first[0]) return first[1];
  if (value >= last[0]) return last[1];

  for (let i = 0; i < stops.length - 1; i++) {
    const [lowValue, lowColor] = stops[i];
    const [highValue, highColor] = stops[i + 1];
    if (value <= highValue) {
      const t = (value - lowValue) / (highValue - lowValue);
      const a = hexToRgb(lowColor);
      const b = hexToRgb(highColor);
      return rgbToHex([
        a[0] + (b[0] - a[0]) * t,
        a[1] + (b[1] - a[1]) * t,
        a[2] + (b[2] - a[2]) * t,
      ]);
    }
  }
  return last[1];
}

/** Position of a value on the ramp, 0–1, clamped. */
export function rentPosition(value: number, scale: RentScale = RENT_DOMAIN): number {
  return Math.min(1, Math.max(0, (value - scale.min) / (scale.max - scale.min)));
}

/** CSS gradient string for legends, derived from the same stops. */
export function rentGradientCss(direction = "to right"): string {
  const parts = RENT_STOPS.map(
    ([value, color]) =>
      `${color} ${Math.round(((value - RENT_DOMAIN.min) / (RENT_DOMAIN.max - RENT_DOMAIN.min)) * 100)}%`,
  );
  return `linear-gradient(${direction}, ${parts.join(", ")})`;
}
