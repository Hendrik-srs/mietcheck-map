import { createStaticClient } from "@/lib/supabase/static";
import { buildTimeline, type RentTimeline, type TimelineRow } from "@/lib/timeline";

const METRIC = "angebotsmiete_median_eur_per_sqm";

interface Row {
  district_id: string;
  period_end: string;
  value_median: number | string | null;
  sample_size: number | null;
  districts: { name: string; level: string; city_id: string } | null;
}

/**
 * Every yearly median for the districts of a city — 12 × 14 rows for
 * Berlin, a few kilobytes. Read once at build/revalidate time and shared by
 * the landing story, the map timeline and the district pages.
 */
export async function getRentTimeline(cityId: string): Promise<RentTimeline> {
  const supabase = createStaticClient();
  const { data, error } = await supabase
    .from("rent_data_points")
    .select(
      "district_id, period_end, value_median, sample_size, districts!inner(name, level, city_id)",
    )
    .eq("metric", METRIC)
    .eq("districts.city_id", cityId)
    .eq("districts.level", "bezirk")
    .order("period_end", { ascending: true });

  if (error) throw error;

  const rows: TimelineRow[] = ((data ?? []) as unknown as Row[])
    .filter((r) => r.districts && r.value_median != null)
    .map((r) => ({
      districtId: r.district_id,
      districtName: r.districts!.name,
      year: Number(r.period_end.slice(0, 4)),
      median: Number(r.value_median),
      sampleSize: r.sample_size,
    }));

  return buildTimeline(rows);
}
