import type { CityId } from "@/lib/cities";
import type { Wohnlage } from "@/lib/mietspiegel/berlin";
import { createStaticClient } from "@/lib/supabase/static";

/**
 * The check's location lookup for a fixed point, for the project page. Same
 * database function as `findDistrictByPoint`, but through the cookie-less
 * client, so the page stays static.
 */
export async function traceDistrict(city: CityId, lon: number, lat: number) {
  const { data, error } = await createStaticClient()
    .rpc("find_district_by_point", { p_city_id: city, p_lon: lon, p_lat: lat })
    .single<{
      district_name: string;
      parent_district_name: string;
      wohnlage: Wohnlage;
      wohnlage_distance_m: number;
    }>();
  if (error) throw error;
  return {
    part: data.district_name,
    district: data.parent_district_name,
    wohnlage: data.wohnlage,
    distanceM: Number(data.wohnlage_distance_m),
  };
}
