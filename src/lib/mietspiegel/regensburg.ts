import table from "./regensburg-2026.json";
import { cents, eurPerSqm, signedPct, type RentReference, type ReferenceStep } from "./types";

/**
 * Mietspiegel Regensburg 2026 — in force since 1 March 2026.
 *
 * A regression model rather than a table of cells: a base rent that depends
 * on floor area only (table 1), then percentages for building age, district
 * and features (tables 2–8). The percentages are *added up* and applied once
 * to the base rent, as the publication's own example does — see the test.
 */

export const REGENSBURG_EDITION = "Mietspiegel Regensburg 2026";
export const REGENSBURG_SIZE = { min: table.minSqm, max: table.maxSqm } as const;
/** Two thirds of comparable flats lie within ±16 % (section 6). */
export const REGENSBURG_RANGE_PCT = 16;

// ── Table 2 ────────────────────────────────────────────────────────────────

const BUILDING_AGE: Array<{ to: number; label: string; pct: number }> = [
  { to: 1945, label: "bis 1945", pct: -7 },
  { to: 1960, label: "1946 bis 1960", pct: -13 },
  { to: 1977, label: "1961 bis 1977", pct: -11 },
  { to: 2001, label: "1978 bis 2001", pct: -8 },
  { to: 2009, label: "2002 bis 2009", pct: -4 },
  { to: 2015, label: "2010 bis 2015", pct: 0 },
  { to: 2019, label: "2016 bis 2019", pct: 7 },
  { to: 2025, label: "2020 bis 2025", pct: 14 },
];
export const REGENSBURG_LAST_YEAR = BUILDING_AGE[BUILDING_AGE.length - 1].to;

// ── Table 3 ────────────────────────────────────────────────────────────────

/**
 * Surcharge per Stadtbezirk. Three districts contain a small area with a
 * different value. Their outlines are only printed as a picture, so we use
 * the higher value — never overstating a tenant's case — and say so.
 */
export const REGENSBURG_LAGE: Record<string, { pct: number; note?: string }> = {
  "Innenstadt": { pct: 7 },
  "Stadtamhof": {
    pct: 7,
    note: "Nördlich des Europakanals entfällt der Lagezuschlag von 7 % für Stadtamhof.",
  },
  "Steinweg–Pfaffenstein": { pct: 0 },
  "Sallern–Gallingkofen": { pct: -13 },
  "Konradsiedlung–Wutzlhofen": { pct: -9 },
  "Brandlberg–Keilberg": {
    pct: -9,
    note: "Gerechnet mit dem Abschlag für Brandlberg (−9 %). In Keilberg sind es −13 %.",
  },
  "Reinhausen": { pct: -9 },
  "Weichs": { pct: -7 },
  "Schwabelweis": { pct: -13 },
  "Ostenviertel": {
    pct: 0,
    note: "Im Ortsteil Irl gilt abweichend ein Abschlag von 13 %.",
  },
  "Kasernenviertel": { pct: -5 },
  "Galgenberg": { pct: -3 },
  "Kumpfmühl–Ziegetsdorf–Neuprüll": { pct: -3 },
  "Großprüfening–Dechbetten–Königswiesen": { pct: -6 },
  "Westenviertel": { pct: 0 },
  "Ober- und Niederwinzer–Kager": { pct: -13 },
  "Oberisling–Graß": { pct: -6 },
  "Burgweinting–Harting": { pct: -6 },
};

// ── Tables 4–8 ─────────────────────────────────────────────────────────────

export type FeatureGroup = "wohnung" | "bad" | "haus";

interface Feature {
  id: string;
  group: FeatureGroup;
  label: string;
  /** Percent of the base rent; bathroom features count points instead. */
  pct?: number;
  points?: 1 | -1;
}

export const REGENSBURG_FEATURES = [
  { id: "einbaukueche", group: "wohnung", label: "Einbauküche", pct: 8 },
  { id: "fussbodenheizung", group: "wohnung", label: "Fußbodenheizung", pct: 7 },
  { id: "rolllaeden", group: "wohnung", label: "Elektrische Rollläden", pct: 5 },
  { id: "tueren", group: "wohnung", label: "Alle Türen ab 90 cm breit", pct: 3 },
  { id: "innentueren", group: "wohnung", label: "Türen seit 2014 erneuert", pct: 8 },
  { id: "teilheizung", group: "wohnung", label: "Ein Zimmer ohne Heizung", pct: -8 },
  { id: "wanne_dusche", group: "bad", label: "Wanne und Dusche", points: 1 },
  { id: "dusche_ebenerdig", group: "bad", label: "Ebenerdige Dusche", points: 1 },
  { id: "handtuchheizung", group: "bad", label: "Handtuchheizkörper", points: 1 },
  { id: "zwei_waschbecken", group: "bad", label: "Zwei Waschbecken", points: 1 },
  { id: "bad_innen", group: "bad", label: "Weder Fenster noch Lüftung", points: -1 },
  { id: "aufzug", group: "haus", label: "Aufzug", pct: 2 },
  { id: "hochhaus", group: "haus", label: "Mehr als 4 Geschosse", pct: -2 },
  { id: "garten", group: "haus", label: "Eigener Garten (Mehrfamilienhaus)", pct: 5 },
  { id: "tiefgarage", group: "haus", label: "Tiefgarage inklusive", pct: 5 },
  { id: "einfamilienhaus", group: "haus", label: "Freistehendes Einfamilienhaus", pct: 9 },
  { id: "spielplatz", group: "haus", label: "Spielplatz bis 200 m", pct: 2 },
  { id: "supermarkt", group: "haus", label: "Supermarkt über 1 km entfernt", pct: -5 },
] as const satisfies readonly Feature[];

export type RegensburgFeature = (typeof REGENSBURG_FEATURES)[number]["id"];

export const REGENSBURG_FLOORS = [
  { id: "mittel", label: "Laminat, Vinyl, Fliesen", pct: -3 },
  { id: "gehoben", label: "Parkett, Dielen", pct: 0 },
  { id: "einfach", label: "PVC, Teppich oder ohne", pct: -11 },
] as const;
export type RegensburgFloor = (typeof REGENSBURG_FLOORS)[number]["id"];

/** Table 8: number of modernisations since 2020, buildings before 2010 only. */
const MODERNISATION_PCT = [0, 3, 7, 10];

/** Table 6: bathroom points → class → percentage. */
export function bathroomClass(points: number): { label: string; pct: number } {
  if (points < 0) return { label: "einfach", pct: -4 };
  if (points === 0) return { label: "durchschnittlich", pct: 0 };
  if (points <= 2) return { label: "gehoben", pct: 4 };
  return { label: "sehr gehoben", pct: 8 };
}

export interface RegensburgInput {
  stadtbezirk: string;
  baujahr: number;
  sizeSqm: number;
  features?: readonly RegensburgFeature[];
  floor?: RegensburgFloor;
  /** 0–3 measures since 2020 (bathroom, electrics, flooring). */
  modernisations?: number;
}

export function regensburgReference(input: RegensburgInput): RentReference | null {
  const size = Math.round(input.sizeSqm);
  if (size < REGENSBURG_SIZE.min || size > REGENSBURG_SIZE.max) return null;
  const age = BUILDING_AGE.find((a) => input.baujahr <= a.to);
  const lage = REGENSBURG_LAGE[input.stadtbezirk];
  if (!age || !lage) return null;

  const base = table.baseRent[size - REGENSBURG_SIZE.min];
  const adjustments: Array<{ label: string; pct: number }> = [
    { label: `Baujahr ${age.label}`, pct: age.pct },
    { label: `Lage ${input.stadtbezirk}`, pct: lage.pct },
  ];

  const chosen = new Set<string>(input.features ?? []);
  let points = 0;
  let anyBathroom = false;
  for (const feature of REGENSBURG_FEATURES) {
    if (!chosen.has(feature.id)) continue;
    if ("points" in feature) {
      points += feature.points;
      anyBathroom = true;
      continue;
    }
    // The surcharge for renewed doors is limited to buildings before 2010.
    if (feature.id === "innentueren" && input.baujahr >= 2010) continue;
    adjustments.push({ label: feature.label, pct: feature.pct });
  }
  if (anyBathroom) {
    const bath = bathroomClass(points);
    adjustments.push({ label: `Bad: ${bath.label}`, pct: bath.pct });
  }

  const floor = REGENSBURG_FLOORS.find((f) => f.id === (input.floor ?? "mittel"))!;
  adjustments.push({ label: `Boden: ${floor.label}`, pct: floor.pct });

  const measures = Math.min(3, Math.max(0, Math.round(input.modernisations ?? 0)));
  if (measures > 0 && input.baujahr < 2010) {
    adjustments.push({
      label: `${measures} ${measures === 1 ? "Modernisierung" : "Modernisierungen"} seit 2020`,
      pct: MODERNISATION_PCT[measures],
    });
  }

  const total = adjustments.reduce((sum, a) => sum + a.pct, 0);
  const local = cents(base * (1 + total / 100));
  const steps: ReferenceStep[] = [
    { label: `Basismiete für ${size} m²`, value: eurPerSqm(base) },
    ...adjustments.map((a) => ({ label: a.label, value: signedPct(a.pct) })),
    { label: `Summe ${signedPct(total)}`, value: eurPerSqm(local) },
  ];

  return {
    edition: REGENSBURG_EDITION,
    lower: cents(local * (1 - REGENSBURG_RANGE_PCT / 100)),
    mean: local,
    upper: cents(local * (1 + REGENSBURG_RANGE_PCT / 100)),
    local,
    basis: `${size} m², Baujahr ${age.label}, ${input.stadtbezirk}`,
    locator: "Tabellen 1 bis 8",
    steps,
    notes: lage.note ? [lage.note] : [],
  };
}
