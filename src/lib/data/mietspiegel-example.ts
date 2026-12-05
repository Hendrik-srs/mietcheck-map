import { createStaticClient } from "@/lib/supabase/static";

export interface MietspiegelExample {
  wohnlage: string;
  baualterLabel: string;
  sizeSqmLabel: string;
  lower: number;
  median: number;
  upper: number;
}

/**
 * One real Mietspiegel row for the landing-page explainer — a typical
 * post-war flat (mittlere Wohnlage, Baujahr 1965, 62 m²). Read through the
 * same RPC the Fairness-Check uses, so the illustration can never show a
 * number the check itself wouldn't.
 */
export async function getMietspiegelExample(): Promise<MietspiegelExample | null> {
  const supabase = createStaticClient();
  const { data, error } = await supabase.rpc("find_mietspiegel_2024_row", {
    p_wohnlage: "mittel",
    p_baujahr: 1965,
    p_size_sqm: 62,
    p_west_ost: null,
  });
  if (error || !Array.isArray(data) || data.length === 0) return null;
  const r = data[0];
  if (r.value_median_eur_per_sqm == null) return null;
  return {
    wohnlage: r.wohnlage,
    baualterLabel: r.baualter_label,
    sizeSqmLabel: r.size_sqm_label,
    lower: Number(r.value_lower_eur_per_sqm),
    median: Number(r.value_median_eur_per_sqm),
    upper: Number(r.value_upper_eur_per_sqm),
  };
}
