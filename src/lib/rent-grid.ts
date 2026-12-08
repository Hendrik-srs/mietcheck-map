import { toSvgPoint, type Frame } from "@/lib/geo-projection";
import { laeaToLonLat } from "@/lib/projections";
import { PAID_RENT_DOMAIN, rentToColor } from "@/lib/rent-color";

/**
 * Draws census cells into an SVG map.
 *
 * Two thousand `<rect>` elements would be 200 KB of markup. Instead all
 * cells of one colour share a single path of small closed squares. The part
 * that draws a square is the same text two thousand times, so it all but
 * disappears in compression.
 *
 * An earlier version used zero-length lines with square caps, which is even
 * shorter. Chrome and Firefox draw those as squares, Safari as little stars.
 */

export interface GridCell {
  col: number;
  /** Counted from the south, as on the census grid. */
  row: number;
  rent: number;
  flats: number;
}

export interface GridOrigin {
  col: number;
  row: number;
}

const COLOR_STEPS = 22;
/** Distance between two waves of the reveal, in cells. */
const RING_CELLS = 5;

/** Centre of a cell in SVG coordinates. */
export function cellPoint(
  frame: Frame,
  origin: GridOrigin,
  cell: Pick<GridCell, "col" | "row">,
): [number, number] {
  const [lon, lat] = laeaToLonLat((cell.col + origin.col) * 100 + 50, (cell.row + origin.row) * 100 + 50);
  return toSvgPoint(frame, lon, lat);
}

/** Edge length of a 100 m cell in SVG units at the map's latitude. */
export function cellSize(frame: Frame, lat: number): number {
  const metresPerDegree = 111_320 * Math.cos((lat * Math.PI) / 180);
  return (100 / metresPerDegree) * frame.scale;
}

export interface GridLayer {
  key: string;
  color: string;
  /** Distance class from the centre; drives the reveal from the inside out. */
  ring: number;
  d: string;
}

export function buildGridLayers(
  frame: Frame,
  origin: GridOrigin,
  cells: GridCell[],
  center: { lon: number; lat: number },
  /** Edge length to draw; slightly under a full cell leaves grid lines. */
  size: number,
): GridLayer[] {
  const [cx, cy] = toSvgPoint(frame, center.lon, center.lat);
  const ringWidth = cellSize(frame, center.lat) * RING_CELLS;
  const s = size.toFixed(2);
  const square = `h${s}v${s}h-${s}z`;
  const { min, max } = PAID_RENT_DOMAIN;

  const layers = new Map<string, GridLayer>();
  for (const cell of cells) {
    const [x, y] = cellPoint(frame, origin, cell);
    const ring = Math.floor(Math.hypot(x - cx, y - cy) / ringWidth);
    const share = Math.min(1, Math.max(0, (cell.rent - min) / (max - min)));
    const step = Math.round(share * COLOR_STEPS);
    const key = `${ring}-${step}`;
    let layer = layers.get(key);
    if (!layer) {
      layer = {
        key,
        ring,
        color: rentToColor(min + (step / COLOR_STEPS) * (max - min), PAID_RENT_DOMAIN),
        d: "",
      };
      layers.set(key, layer);
    }
    layer.d += `M${(x - size / 2).toFixed(1)} ${(y - size / 2).toFixed(1)}${square}`;
  }
  return [...layers.values()].sort((a, b) => a.ring - b.ring);
}
