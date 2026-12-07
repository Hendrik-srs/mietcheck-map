import { cache } from "react";

import facts from "@/lib/data/regensburg.json";
import { getDistrictsOverview } from "@/lib/data/overview";
import type { GridCell } from "@/lib/rent-grid";
import { createStaticClient } from "@/lib/supabase/static";
import { buildDistrictShapes } from "@/lib/svg-shapes";

/**
 * Regensburg's figures.
 *
 * Unlike Berlin there is no open series of asking rents per district, but
 * the census has something Berlin's series lacks: what sitting tenants
 * really pay, on a 100 m grid. Together with the Mietspiegel and the BBSR's
 * city-wide asking rent that makes three levels — paid, customary, asked.
 */

export const ZENSUS_SOURCE_ID = "zensus_2022_nettokaltmiete";
export const PAID_RENT_METRIC = "nettokaltmiete_eur_per_sqm";

/** What tenants paid on census day, city-wide (flat-weighted). */
export const REGENSBURG_PAID = facts.paidRent;
/** What landlords ask, city-wide (BBSR). */
export const REGENSBURG_ASKED = facts.askingRent;
/**
 * "Durchschnittliche Nettomiete unabhängig von allen Wohnwertmerkmalen",
 * Mietspiegel Regensburg 2026, section 4.
 */
export const REGENSBURG_CUSTOMARY = { value: 10.92, year: 2026 };

export const REGENSBURG_GRID = {
  cols: facts.cols,
  rows: facts.rows,
  origin: facts.origin,
  cells: facts.cells.map(([col, row, rent, flats]): GridCell => ({ col, row, rent, flats })),
};

export interface DistrictRent {
  id: string;
  name: string;
  /** Mean net cold rent paid, €/m². */
  value: number;
  flats: number;
  rank: number;
}

/** Paid rents per Stadtbezirk, highest first. */
export const getRegensburgRents = cache(async (): Promise<DistrictRent[]> => {
  const supabase = createStaticClient();
  const { data, error } = await supabase
    .from("rent_data_points")
    .select("value_median, sample_size, districts!inner(id, name, city_id, level)")
    .eq("source_id", ZENSUS_SOURCE_ID)
    .eq("metric", PAID_RENT_METRIC)
    .eq("districts.city_id", "regensburg")
    .eq("districts.level", "bezirk");
  if (error) throw error;

  return (data ?? [])
    .map((row) => {
      // PostgREST returns an object for a to-one join; the generic types say array.
      const d = row.districts as unknown as { id: string; name: string };
      return { id: d.id, name: d.name, value: Number(row.value_median), flats: row.sample_size ?? 0 };
    })
    .sort((a, b) => b.value - a.value)
    .map((d, i) => ({ ...d, rank: i + 1 }));
});

export const getRegensburgBundle = cache(async () => {
  const [rents, overview] = await Promise.all([
    getRegensburgRents(),
    getDistrictsOverview("regensburg"),
  ]);
  return { rents, shapes: buildDistrictShapes(overview, 520) };
});
