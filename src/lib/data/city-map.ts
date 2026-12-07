import type { Geometry, Position } from "geojson";

import { CITIES, type CityId } from "@/lib/cities";
import { getDistrictsGeoJSON } from "@/lib/data/districts";
import type { DistrictsOverview } from "@/lib/data/overview";
import { getRegensburgRents, REGENSBURG_PAID } from "@/lib/data/regensburg";
import { dropSliverParts, largestRingCenter } from "@/lib/geo-projection";
import { createStaticClient } from "@/lib/supabase/static";

/**
 * Everything the interactive map needs for one city, served as a static JSON
 * file by /api/karte/[stadt].
 *
 * It used to travel inside the page's HTML, which made the document 255 KB
 * and had every other page prefetch those 255 KB again for its link to the
 * map. As a separate file the page is light and the browser loads geometry
 * and map library in parallel.
 */

export interface MapDistrict {
  id: string;
  name: string;
  /** Label anchor, guaranteed to lie inside the district. */
  label: [number, number];
  /** year → €/m² */
  values: Record<number, number>;
  /** year → number of adverts or flats behind the value */
  samples: Record<number, number>;
  geometry: Geometry;
}

export interface CityMapData {
  city: CityId;
  years: number[];
  /** year → city-wide mean */
  mean: Record<number, number>;
  source: { name: string; url: string | null };
  districts: MapDistrict[];
}

/** About 10 m: invisible at the zoom levels the map allows for districts. */
const TOLERANCE_DEG = 0.0001;
/** Five decimals are about one metre. */
const round = (v: number) => Math.round(v * 1e5) / 1e5;

function compact(geometry: Geometry): Geometry {
  const clean = dropSliverParts(geometry);
  const roundAll = (c: unknown): unknown =>
    Array.isArray(c) && typeof c[0] === "number"
      ? (c as Position).slice(0, 2).map(round)
      : (c as unknown[]).map(roundAll);
  return "coordinates" in clean
    ? ({ ...clean, coordinates: roundAll(clean.coordinates) } as Geometry)
    : clean;
}

export async function getCityMap(city: CityId): Promise<CityMapData> {
  const supabase = createStaticClient();
  const [full, simplified, paid] = await Promise.all([
    getDistrictsGeoJSON(city),
    supabase.rpc("get_districts_overview", { p_city_id: city, p_tolerance: TOLERANCE_DEG }),
    city === "regensburg" ? getRegensburgRents() : null,
  ]);
  if (simplified.error) throw simplified.error;
  const shapeOf = new Map(
    (simplified.data as DistrictsOverview).features.map((f) => [String(f.properties.id), f.geometry]),
  );
  const paidOf = new Map(paid?.map((d) => [d.id, d]));

  const districts = full.features.map(({ properties: p, geometry }): MapDistrict => {
    const id = String(p.id);
    const values: Record<number, number> = {};
    const samples: Record<number, number> = {};
    const rent = paidOf.get(id);
    if (rent) {
      values[REGENSBURG_PAID.year] = rent.value;
      samples[REGENSBURG_PAID.year] = rent.flats;
    }
    for (const point of p.rent_history ?? []) {
      const year = Number(point.period_end.slice(0, 4));
      values[year] = Number(point.value_median);
      if (point.sample_size != null) samples[year] = point.sample_size;
    }
    const anchor =
      p.label_lon != null && p.label_lat != null
        ? ([p.label_lon, p.label_lat] as [number, number])
        : largestRingCenter(geometry);
    return {
      id,
      name: p.name,
      label: (anchor ?? [CITIES[city].center.lon, CITIES[city].center.lat]).map(round) as [number, number],
      values,
      samples,
      geometry: compact(shapeOf.get(id) ?? geometry),
    };
  });

  const years = [...new Set(districts.flatMap((d) => Object.keys(d.values).map(Number)))].sort(
    (a, b) => a - b,
  );
  const mean: Record<number, number> = {};
  for (const year of years) {
    const values = districts.map((d) => d.values[year]).filter((v) => v != null);
    mean[year] = values.reduce((a, b) => a + b, 0) / values.length;
  }
  // The census mean is weighted by flats, not by district.
  if (city === "regensburg") mean[REGENSBURG_PAID.year] = REGENSBURG_PAID.value;

  const sourced = full.features.find((f) => f.properties.rent_source_name)?.properties;
  return {
    city,
    years,
    mean,
    source:
      city === "regensburg"
        ? {
            name: "Zensus 2022, Statistische Ämter des Bundes und der Länder",
            url: "https://www.destatis.de/DE/Themen/Gesellschaft-Umwelt/Bevoelkerung/Zensus2022/_inhalt.html",
          }
        : { name: sourced?.rent_source_name ?? "IBB Wohnungsmarktbericht", url: sourced?.rent_source_url ?? null },
    districts,
  };
}
