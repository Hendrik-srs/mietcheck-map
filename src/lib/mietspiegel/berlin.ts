import rows from "./berlin-2026.json";
import { cents, eurPerSqm, signedPct, type RentReference, type ReferenceStep } from "./types";

/**
 * Berliner Mietspiegel 2026 — in force since 28 May 2026.
 *
 * 189 table rows (location × building age × floor area), extracted from the
 * official PDF by `scripts/extract/berlin-mietspiegel.ts`. The lookup is a
 * plain function over checked-in data: no round-trip, and testable against
 * the worked examples printed in the publication.
 */

export type Wohnlage = "einfach" | "mittel" | "gut";
export type Stadtseite = "west" | "ost";

export interface BerlinRow {
  zeile: number;
  wohnlage: Wohnlage;
  /** "1965 bis 1972" */
  baujahr: string;
  from: number | null;
  to: number;
  /** Only 1973–1990 is split into West and Ost. */
  seite: Stadtseite | null;
  minSqm: number | null;
  /** Exclusive: "bis unter". */
  maxSqm: number | null;
  lower: number;
  mean: number;
  upper: number;
}

export const BERLIN_ROWS = rows as BerlinRow[];
export const BERLIN_EDITION = "Berliner Mietspiegel 2026";
/** The table covers buildings ready for occupancy by 31 December 2024. */
export const BERLIN_LAST_YEAR = 2024;

const TABLE: Record<Wohnlage, string> = { einfach: "9.1", mittel: "9.2", gut: "9.3" };
export const WOHNLAGE_LABEL: Record<Wohnlage, string> = {
  einfach: "einfache",
  mittel: "mittlere",
  gut: "gute",
};

export function findBerlinRow(
  wohnlage: Wohnlage,
  baujahr: number,
  sizeSqm: number,
  seite: Stadtseite,
): BerlinRow | null {
  return (
    BERLIN_ROWS.find(
      (r) =>
        r.wohnlage === wohnlage &&
        (r.from == null || baujahr >= r.from) &&
        baujahr <= r.to &&
        (r.seite == null || r.seite === seite) &&
        (r.minSqm == null || sizeSqm >= r.minSqm) &&
        (r.maxSqm == null || sizeSqm < r.maxSqm),
    ) ?? null
  );
}

export function sizeLabel(row: Pick<BerlinRow, "minSqm" | "maxSqm">): string {
  if (row.minSqm == null && row.maxSqm == null) return "alle Wohnflächen";
  if (row.maxSqm == null) return `ab ${row.minSqm} m²`;
  if (row.minSqm == null) return `unter ${row.maxSqm} m²`;
  return `${row.minSqm} bis unter ${row.maxSqm} m²`;
}

/**
 * The five feature groups of the official guide for placing a flat within
 * its range (section 11). Each group counts as predominantly rent-raising
 * (+20 %), neutral or rent-lowering (−20 %).
 */
export const BERLIN_FEATURE_GROUPS = [
  {
    id: "bad",
    label: "Bad und WC",
    plus: "Wanne und Dusche getrennt, großes Waschbecken, Fußbodenheizung",
    minus: "kein Fenster, unter 4 m², nicht beheizbar",
  },
  {
    id: "kueche",
    label: "Küche",
    plus: "Einbauküche mit Herd und Spüle, Dunstabzug, Geschirrspüler",
    minus: "kein Backofen, keine Spüle, kein Platz für einen Geschirrspüler",
  },
  {
    id: "wohnung",
    label: "Wohnung",
    plus: "großer Balkon, hochwertiges Parkett, Abstellraum",
    minus: "kein Balkon, Leitungen auf Putz, Durchgangszimmer",
  },
  {
    id: "gebaeude",
    label: "Gebäude",
    plus: "Fahrradraum, gute Dämmung, gepflegtes Treppenhaus",
    minus: "kein Keller, schlechter Zustand, hoher Energieverbrauch",
  },
  {
    id: "umfeld",
    label: "Wohnumfeld",
    plus: "besonders ruhig, gestaltete Außenanlage, eigener Garten",
    minus: "starker Lärm oder Geruch, kein Fahrradplatz",
  },
] as const;

export type BerlinFeatureGroup = (typeof BERLIN_FEATURE_GROUPS)[number]["id"];
export type BerlinFeatures = Partial<Record<BerlinFeatureGroup, -1 | 0 | 1>>;

/**
 * Section 10/11: every group shifts the flat by 20 % of the distance from
 * the mean towards the upper or lower end of the range.
 */
export function placeInRange(
  row: Pick<BerlinRow, "lower" | "mean" | "upper">,
  features: BerlinFeatures,
): { pct: number; local: number } {
  const pct = 20 * Object.values(features).reduce<number>((sum, v) => sum + (v ?? 0), 0);
  const span = pct >= 0 ? row.upper - row.mean : row.mean - row.lower;
  return { pct, local: cents(row.mean + (pct / 100) * span) };
}

export function berlinReference(input: {
  wohnlage: Wohnlage;
  baujahr: number;
  sizeSqm: number;
  seite: Stadtseite;
  features?: BerlinFeatures;
}): RentReference | null {
  const row = findBerlinRow(input.wohnlage, input.baujahr, input.sizeSqm, input.seite);
  if (!row) return null;

  const features = input.features ?? {};
  const { pct, local } = placeInRange(row, features);
  const described = Object.values(features).some((v) => v);

  const side = row.seite ? ` ${row.seite === "ost" ? "Ost" : "West"}` : "";
  const steps: ReferenceStep[] = [
    { label: `Tabelle ${TABLE[row.wohnlage]}, Zeile ${row.zeile}`, value: eurPerSqm(row.mean) },
  ];
  if (described) {
    for (const group of BERLIN_FEATURE_GROUPS) {
      const v = features[group.id];
      if (v) steps.push({ label: group.label, value: signedPct(v * 20) });
    }
    steps.push({
      label: `${signedPct(pct)} der ${pct >= 0 ? "oberen" : "unteren"} Spanne`,
      value: eurPerSqm(local),
    });
  }

  return {
    edition: BERLIN_EDITION,
    lower: row.lower,
    mean: row.mean,
    upper: row.upper,
    local,
    basis: `${sizeLabel(row)}, Baujahr ${row.baujahr}${side}, ${WOHNLAGE_LABEL[row.wohnlage]} Wohnlage`,
    locator: `Tabelle ${TABLE[row.wohnlage]}, Zeile ${row.zeile}`,
    steps,
    notes: [],
  };
}
