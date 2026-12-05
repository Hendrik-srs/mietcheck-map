/**
 * Rent timeline: one series per district, plus the derived figures the
 * landing page, the map and the district pages all quote.
 *
 * Pure functions only — the database read lives in `lib/data/timeline.ts`.
 * Keeping the arithmetic here makes it unit-testable and guarantees every
 * page computes "+119 % since 2012" the same way.
 */

export interface TimelineRow {
  districtId: string;
  districtName: string;
  year: number;
  median: number;
  sampleSize: number | null;
}

export interface DistrictSeries {
  id: string;
  name: string;
  /** Median per year, €/m² net cold rent. */
  values: Record<number, number>;
  sampleSizes: Record<number, number | null>;
}

export interface RentTimeline {
  /** Ascending, gap-free only if the source is — callers must not assume it. */
  years: number[];
  districts: DistrictSeries[];
  /**
   * Mean of the district medians per year. Not a city-wide median (the IBB
   * doesn't publish one per year) — labelled as such wherever it is shown.
   */
  cityMean: Record<number, number>;
}

export function buildTimeline(rows: TimelineRow[]): RentTimeline {
  const byDistrict = new Map<string, DistrictSeries>();
  const yearSet = new Set<number>();

  for (const row of rows) {
    if (!Number.isFinite(row.median)) continue;
    yearSet.add(row.year);
    let series = byDistrict.get(row.districtId);
    if (!series) {
      series = { id: row.districtId, name: row.districtName, values: {}, sampleSizes: {} };
      byDistrict.set(row.districtId, series);
    }
    series.values[row.year] = row.median;
    series.sampleSizes[row.year] = row.sampleSize;
  }

  const years = [...yearSet].sort((a, b) => a - b);
  const districts = [...byDistrict.values()].sort((a, b) =>
    a.name.localeCompare(b.name, "de"),
  );

  const cityMean: Record<number, number> = {};
  for (const year of years) {
    const values = districts
      .map((d) => d.values[year])
      .filter((v): v is number => typeof v === "number");
    if (values.length > 0) {
      cityMean[year] = values.reduce((a, b) => a + b, 0) / values.length;
    }
  }

  return { years, districts, cityMean };
}

/** Relative change in percent, or null when either end is missing. */
export function changePct(from: number | undefined, to: number | undefined): number | null {
  if (from == null || to == null || from === 0) return null;
  return ((to - from) / from) * 100;
}

/** Compound annual growth rate in percent. */
export function cagrPct(
  from: number | undefined,
  to: number | undefined,
  years: number,
): number | null {
  if (from == null || to == null || from <= 0 || years <= 0) return null;
  return (Math.pow(to / from, 1 / years) - 1) * 100;
}

/**
 * Value of a series at a fractional year, linearly interpolated between the
 * two surrounding observations. Drives the smooth colour morph on the
 * animated maps; clamps to the first/last observation outside the range.
 */
export function valueAt(values: Record<number, number>, t: number): number | null {
  const years = Object.keys(values)
    .map(Number)
    .sort((a, b) => a - b);
  if (years.length === 0) return null;
  if (t <= years[0]) return values[years[0]];
  if (t >= years[years.length - 1]) return values[years[years.length - 1]];

  for (let i = 0; i < years.length - 1; i++) {
    const lo = years[i];
    const hi = years[i + 1];
    if (t >= lo && t <= hi) {
      const f = (t - lo) / (hi - lo);
      return values[lo] + (values[hi] - values[lo]) * f;
    }
  }
  return values[years[years.length - 1]];
}

export interface RankedDistrict {
  id: string;
  name: string;
  value: number;
  rank: number;
  change: number | null;
}

/** Districts ordered by their median in `year`, most expensive first. */
export function rankDistricts(timeline: RentTimeline, year: number): RankedDistrict[] {
  const first = timeline.years[0];
  return timeline.districts
    .filter((d) => typeof d.values[year] === "number")
    .map((d) => ({
      id: d.id,
      name: d.name,
      value: d.values[year],
      change: changePct(d.values[first], d.values[year]),
    }))
    .sort((a, b) => b.value - a.value)
    .map((d, i) => ({ ...d, rank: i + 1 }));
}
