import { createClient } from "@/lib/supabase/server";
import type { Stadtseite } from "@/lib/mietspiegel/berlin";

export interface DistrictRentLookup {
  /**
   * Feinster passender Treffer für die Adresse — kann ein Ortsteil sein
   * (level='ortsteil') oder, falls keine Ortsteile ingestiert sind, ein
   * Bezirk (level='bezirk').
   */
  districtId: string;
  districtName: string;
  districtLevel: "bezirk" | "ortsteil" | "plz";
  /**
   * Bezirk, in dem der Treffer liegt. Bei Bezirks-Treffer identisch mit
   * districtId/Name. Rent-Daten beziehen sich immer auf diese Granularität.
   */
  parentDistrictId: string;
  parentDistrictName: string;
  rentMedian: number | null;
  rentSampleSize: number | null;
  rentPeriodStart: string | null;
  rentPeriodEnd: string | null;
  rentMetric: string | null;
  rentSourceId: string | null;
  rentSourceName: string | null;
  rentSourcePublisher: string | null;
  rentSourceUrl: string | null;
  /** "einfach" / "mittel" / "gut" — null wenn berlin_wohnlagen leer ist */
  wohnlage: "einfach" | "mittel" | "gut" | null;
  wohnlageStrasse: string | null;
  wohnlageHausnummer: string | null;
  wohnlagePlz: string | null;
  /** Distanz in Metern zur nächsten klassifizierten Adresse */
  wohnlageDistanceM: number | null;
}

interface RpcRow {
  district_id: string;
  district_name: string;
  district_level: "bezirk" | "ortsteil" | "plz";
  parent_district_id: string;
  parent_district_name: string;
  rent_median: number | string | null;
  rent_sample_size: number | null;
  rent_period_start: string | null;
  rent_period_end: string | null;
  rent_metric: string | null;
  rent_source_id: string | null;
  rent_source_name: string | null;
  rent_source_publisher: string | null;
  rent_source_url: string | null;
  wohnlage: "einfach" | "mittel" | "gut" | null;
  wohnlage_strasse: string | null;
  wohnlage_hausnummer: string | null;
  wohnlage_plz: string | null;
  wohnlage_distance_m: number | string | null;
}

export async function findDistrictByPoint(
  cityId: string,
  lon: number,
  lat: number,
): Promise<DistrictRentLookup | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("find_district_by_point", {
    p_city_id: cityId,
    p_lon: lon,
    p_lat: lat,
  });
  if (error) throw error;

  const rows = data as RpcRow[] | null;
  if (!rows || rows.length === 0) return null;

  const row = rows[0];
  return {
    districtId: row.district_id,
    districtName: row.district_name,
    districtLevel: row.district_level,
    parentDistrictId: row.parent_district_id,
    parentDistrictName: row.parent_district_name,
    rentMedian: row.rent_median == null ? null : Number(row.rent_median),
    rentSampleSize: row.rent_sample_size,
    rentPeriodStart: row.rent_period_start,
    rentPeriodEnd: row.rent_period_end,
    rentMetric: row.rent_metric,
    rentSourceId: row.rent_source_id,
    rentSourceName: row.rent_source_name,
    rentSourcePublisher: row.rent_source_publisher,
    rentSourceUrl: row.rent_source_url,
    wohnlage: row.wohnlage,
    wohnlageStrasse: row.wohnlage_strasse,
    wohnlageHausnummer: row.wohnlage_hausnummer,
    wohnlagePlz: row.wohnlage_plz,
    wohnlageDistanceM:
      row.wohnlage_distance_m == null ? null : Number(row.wohnlage_distance_m),
  };
}

/**
 * West or Ost for the classified address next to the flat. Decides the table
 * row for buildings from 1973 to 1990; the address catalogue carries it, so
 * there is no need to guess from the district.
 */
export async function findStadtseite(district: DistrictRentLookup): Promise<Stadtseite | null> {
  const { wohnlagePlz: plz, wohnlageStrasse: strasse, wohnlageHausnummer: nr } = district;
  if (!plz || !strasse || !nr) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("berlin_wohnlagen")
    .select("stadtteil")
    .eq("plz", plz)
    .eq("strasse", strasse)
    .eq("hausnummer", nr)
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  const side = String(data?.stadtteil ?? "").toLowerCase();
  return side === "west" || side === "ost" ? side : null;
}

// Pure scoring lives in lib/assess.ts so it can be unit-tested without a
// database; re-exported here for existing imports.
export { assessFairness } from "@/lib/assess";
export type { FairnessAssessment, Verdict } from "@/lib/assess";
