/**
 * Pure scoring for the Fairness-Check: market comparison and Mietspiegel
 * position. No I/O — the database lookups live in lib/data/*, so these rules
 * can be unit-tested directly (see assess.test.ts).
 */

export interface MietspiegelRow {
  zeileNr: number;
  wohnlage: "einfach" | "mittel" | "gut";
  baualterLabel: string;
  sizeSqmLabel: string;
  westOst: "west" | "ost" | null;
  valueLowerEurPerSqm: number;
  valueMedianEurPerSqm: number;
  valueUpperEurPerSqm: number;
  sampleTooSmall: boolean;
}

export type Verdict = "guenstig" | "marktueblich" | "ueber_markt" | "weit_ueber_markt";

export interface FairnessAssessment {
  pricePerSqm: number;
  comparisonMedian: number;
  deviationPct: number;          // ((price - median) / median) * 100
  monthlyOverpay: number;        // (price - median) * sqm, may be negative
  yearlyOverpay: number;
  verdict: Verdict;
  verdictLabel: string;
  verdictDescription: string;
}

export function assessFairness(
  monthlyRentEur: number,
  sizeSqm: number,
  comparisonMedianEurPerSqm: number,
): FairnessAssessment {
  const pricePerSqm = monthlyRentEur / sizeSqm;
  const deviationPct =
    ((pricePerSqm - comparisonMedianEurPerSqm) / comparisonMedianEurPerSqm) * 100;
  const monthlyOverpay = (pricePerSqm - comparisonMedianEurPerSqm) * sizeSqm;
  const yearlyOverpay = monthlyOverpay * 12;

  let verdict: Verdict;
  let verdictLabel: string;
  let verdictDescription: string;

  // Compare on a rounded value: 840 € on 50 m² against 16 €/m² is exactly
  // +5 %, but in floating point it comes out as 5.000000000000004 and would
  // tip into the next band. Thresholds are meant in whole percent.
  const band = Math.round(deviationPct * 1e6) / 1e6;

  if (band < -5) {
    verdict = "guenstig";
    verdictLabel = "Günstig";
    verdictDescription =
      "Deine Miete liegt deutlich unter dem Bezirks-Median. Glück gehabt — oder du hast gut verhandelt.";
  } else if (band <= 5) {
    verdict = "marktueblich";
    verdictLabel = "Marktüblich";
    verdictDescription =
      "Deine Miete liegt im üblichen Rahmen für deinen Bezirk. Der Markt-Median selbst kann allerdings hoch sein.";
  } else if (band <= 15) {
    verdict = "ueber_markt";
    verdictLabel = "Über dem Markt";
    verdictDescription =
      "Deine Miete liegt über dem Bezirks-Median. Eine genaue Mietspiegel-Prüfung kann sich lohnen.";
  } else {
    verdict = "weit_ueber_markt";
    verdictLabel = "Deutlich über dem Markt";
    verdictDescription =
      "Deine Miete liegt klar über dem Bezirks-Median. Mietpreisbremse-Prüfung dringend empfohlen.";
  }

  return {
    pricePerSqm,
    comparisonMedian: comparisonMedianEurPerSqm,
    deviationPct,
    monthlyOverpay,
    yearlyOverpay,
    verdict,
    verdictLabel,
    verdictDescription,
  };
}

export type MietspiegelVerdict =
  | "unter_spanne"
  | "in_spanne_unten"
  | "in_spanne_mitte"
  | "in_spanne_oben"
  | "ueber_spanne"
  | "ueber_mietpreisbremse";

export interface MietspiegelAssessment {
  pricePerSqm: number;
  row: MietspiegelRow;
  /** Mittelwert × 1.10 — die typische Mietpreisbremsen-Schwelle */
  mietpreisbremseLimitEurPerSqm: number;
  /** Differenz pro m² zum Mittelwert */
  deviationFromMedianEurPerSqm: number;
  /** monatlich ggü. Mittelwert (positiv = User zahlt mehr) */
  monthlyDeviationFromMedian: number;
  yearlyDeviationFromMedian: number;
  verdict: MietspiegelVerdict;
  verdictLabel: string;
  verdictDescription: string;
  /** True wenn die Miete > Mittelwert+10% liegt — möglicher Mietpreisbremsen-Fall */
  potentialMietpreisbremseViolation: boolean;
}

export function assessMietspiegel(
  monthlyRentEur: number,
  sizeSqm: number,
  row: MietspiegelRow,
): MietspiegelAssessment {
  const pricePerSqm = monthlyRentEur / sizeSqm;
  const lower = row.valueLowerEurPerSqm;
  const median = row.valueMedianEurPerSqm;
  const upper = row.valueUpperEurPerSqm;
  const mietpreisbremseLimit = median * 1.1;

  const deviationFromMedian = pricePerSqm - median;
  const monthlyDeviationFromMedian = deviationFromMedian * sizeSqm;
  const yearlyDeviationFromMedian = monthlyDeviationFromMedian * 12;

  let verdict: MietspiegelVerdict;
  let verdictLabel: string;
  let verdictDescription: string;

  if (pricePerSqm < lower) {
    verdict = "unter_spanne";
    verdictLabel = "Unter dem Mietspiegel";
    verdictDescription =
      "Deine Miete liegt unter der unteren Spanne des Mietspiegels für diesen Wohnungstyp.";
  } else if (pricePerSqm > upper) {
    verdict = "ueber_spanne";
    verdictLabel = "Über der oberen Spanne";
    verdictDescription =
      "Deine Miete liegt über der oberen Mietspiegel-Spanne. Eine Mietpreisbremsen-Prüfung ist dringend angezeigt.";
  } else if (pricePerSqm > mietpreisbremseLimit) {
    verdict = "ueber_mietpreisbremse";
    verdictLabel = "Über Mittelwert + 10 %";
    verdictDescription =
      "Deine Miete liegt zwischen Mittelwert + 10 % und der oberen Spanne. Je nach Ausstattung kann das ein Mietpreisbremsen-Verstoß sein.";
  } else if (pricePerSqm < median) {
    verdict = "in_spanne_unten";
    verdictLabel = "In der unteren Spanne";
    verdictDescription =
      "Deine Miete liegt zwischen unterer Spanne und Mittelwert — typisch für Wohnungen mit weniger guter Ausstattung.";
  } else if (Math.abs(pricePerSqm - median) / median <= 0.05) {
    verdict = "in_spanne_mitte";
    verdictLabel = "Am Mittelwert";
    verdictDescription =
      "Deine Miete liegt nahe dem Mietspiegel-Mittelwert für diesen Wohnungstyp.";
  } else {
    verdict = "in_spanne_oben";
    verdictLabel = "Im oberen Drittel der Spanne";
    verdictDescription =
      "Deine Miete liegt zwischen Mittelwert und Mittelwert + 10 % — meist innerhalb der Mietpreisbremse.";
  }

  return {
    pricePerSqm,
    row,
    mietpreisbremseLimitEurPerSqm: mietpreisbremseLimit,
    deviationFromMedianEurPerSqm: deviationFromMedian,
    monthlyDeviationFromMedian,
    yearlyDeviationFromMedian,
    verdict,
    verdictLabel,
    verdictDescription,
    potentialMietpreisbremseViolation: pricePerSqm > mietpreisbremseLimit,
  };
}

/**
 * Konservativer West/Ost-Default für 1973–1990 ohne Adress-Lookup im
 * Straßenverzeichnis. Bezirke laut Gebietsstand vor der Reform 31.12.2000:
 * Friedrichshain, Hellersdorf, Hohenschönhausen, Köpenick, Lichtenberg,
 * Marzahn, Mitte (Ost-Teil), Pankow, Prenzlauer Berg, Treptow, Weißensee.
 * Alles andere ist West (inkl. West-Staaken-Sonderfall, der hier ignoriert
 * wird — siehe Roadmap Phase 2.2b).
 */
const OST_BEZIRKE_PRE_2001 = new Set([
  "friedrichshain-kreuzberg", // Friedrichshain-Anteil; konservativ Ost
  "lichtenberg",
  "marzahn-hellersdorf",
  "pankow",
  "treptow-köpenick",
]);

export function inferWestOstFromBezirk(bezirkName: string): "west" | "ost" {
  const normalized = bezirkName.trim().toLowerCase();
  return OST_BEZIRKE_PRE_2001.has(normalized) ? "ost" : "west";
}
