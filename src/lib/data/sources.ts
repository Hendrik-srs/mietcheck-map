import { cache } from "react";

import { createStaticClient } from "@/lib/supabase/static";

export type DataSourceType =
  | "mietspiegel"
  | "destatis"
  | "bbsr"
  | "gutachterausschuss"
  | "public_company_report"
  | "market_report"
  | "open_data"
  | "crowdsourced";

export interface DataSource {
  id: string;
  name: string;
  publisher: string;
  source_url: string | null;
  license: string | null;
  source_type: DataSourceType;
  reference_date: string | null;
  fetched_at: string;
  notes: string | null;
}

/** Editions the site no longer draws on. Kept in the table as a record. */
const SUPERSEDED = ["berlin_mietspiegel_2024", "berlin_wohnlagen_mietspiegel_2024"];

/**
 * Every data source in use, for the transparency table on /quellen. Sorted
 * by source type so related entries cluster.
 */
export const getAllDataSources = cache(async (): Promise<DataSource[]> => {
  const supabase = createStaticClient();
  const { data, error } = await supabase
    .from("data_sources")
    .select(
      "id, name, publisher, source_url, license, source_type, reference_date, fetched_at, notes",
    )
    .not("id", "in", `(${SUPERSEDED.join(",")})`)
    .order("source_type", { ascending: true })
    .order("reference_date", { ascending: false, nullsFirst: false });

  if (error) throw error;
  return (data ?? []) as DataSource[];
});

export const SOURCE_TYPE_LABELS: Record<DataSourceType, string> = {
  mietspiegel: "Mietspiegel",
  destatis: "Statistisches Bundesamt",
  bbsr: "BBSR",
  gutachterausschuss: "Gutachterausschuss",
  public_company_report: "Geschäftsbericht",
  market_report: "Marktbericht",
  open_data: "Open Data",
  crowdsourced: "Crowdsourced",
};
