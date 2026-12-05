import { createClient } from "@/lib/supabase/server";

import type { MietspiegelRow } from "@/lib/assess";

export type { MietspiegelRow } from "@/lib/assess";

interface RpcRow {
  zeile_nr: number;
  wohnlage: "einfach" | "mittel" | "gut";
  baualter_label: string;
  size_sqm_label: string;
  west_ost: "west" | "ost" | null;
  value_lower_eur_per_sqm: number | string | null;
  value_median_eur_per_sqm: number | string | null;
  value_upper_eur_per_sqm: number | string | null;
  sample_too_small: boolean;
}

export async function findMietspiegelRow(
  wohnlage: "einfach" | "mittel" | "gut",
  baujahr: number,
  sizeSqm: number,
  westOst: "west" | "ost" | null = null,
): Promise<MietspiegelRow | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("find_mietspiegel_2024_row", {
    p_wohnlage: wohnlage,
    p_baujahr: baujahr,
    p_size_sqm: sizeSqm,
    p_west_ost: westOst,
  });
  if (error) throw error;

  const rows = data as RpcRow[] | null;
  if (!rows || rows.length === 0) return null;

  const r = rows[0];
  if (
    r.value_lower_eur_per_sqm == null ||
    r.value_median_eur_per_sqm == null ||
    r.value_upper_eur_per_sqm == null
  ) {
    return null;
  }

  return {
    zeileNr: r.zeile_nr,
    wohnlage: r.wohnlage,
    baualterLabel: r.baualter_label,
    sizeSqmLabel: r.size_sqm_label,
    westOst: r.west_ost,
    valueLowerEurPerSqm: Number(r.value_lower_eur_per_sqm),
    valueMedianEurPerSqm: Number(r.value_median_eur_per_sqm),
    valueUpperEurPerSqm: Number(r.value_upper_eur_per_sqm),
    sampleTooSmall: r.sample_too_small,
  };
}

export { assessMietspiegel, inferWestOstFromBezirk } from "@/lib/assess";
export type { MietspiegelAssessment, MietspiegelVerdict } from "@/lib/assess";
