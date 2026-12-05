import { cache } from "react";

import { getDistrictsOverview } from "@/lib/data/overview";
import { getAllDataSources, type DataSource } from "@/lib/data/sources";
import { getRentTimeline } from "@/lib/data/timeline";
import { buildDistrictShapes, type ShapeSet } from "@/lib/svg-shapes";
import type { RentTimeline } from "@/lib/timeline";

export interface BerlinBundle {
  timeline: RentTimeline;
  shapes: ShapeSet;
  /** The market report behind the rent figures. */
  rentSource: DataSource | null;
}

/**
 * Everything the district pages need, fetched once per request.
 *
 * `cache` dedupes across generateMetadata, the page and the OG image within
 * one render, so a district page costs three small queries — instead of
 * the 1.2 MB full-geometry RPC each piece used to call on its own.
 */
export const getBerlinBundle = cache(async (): Promise<BerlinBundle> => {
  const [overview, timeline, sources] = await Promise.all([
    getDistrictsOverview("berlin"),
    getRentTimeline("berlin"),
    getAllDataSources(),
  ]);
  return {
    timeline,
    shapes: buildDistrictShapes(overview, 520),
    rentSource: sources.find((s) => s.source_type === "market_report") ?? null,
  };
});
