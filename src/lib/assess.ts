import type { RentReference } from "@/lib/mietspiegel/types";

/**
 * Pure scoring for the Fairness-Check: market comparison and Mietspiegel
 * position. No I/O — lookups live in lib/data/* and lib/mietspiegel/*, so
 * these rules can be unit-tested directly (see assess.test.ts).
 */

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

/**
 * @param yardstick how the comparison value is called in a sentence, in the
 *   dative: "dem Bezirks-Median", "dem Regensburger Angebots-Durchschnitt"
 */
export function assessFairness(
  monthlyRentEur: number,
  sizeSqm: number,
  comparisonMedianEurPerSqm: number,
  yardstick = "dem Bezirks-Median",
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
      `Deine Miete liegt deutlich unter ${yardstick}. Glück gehabt — oder du hast gut verhandelt.`;
  } else if (band <= 5) {
    verdict = "marktueblich";
    verdictLabel = "Marktüblich";
    verdictDescription =
      `Deine Miete entspricht etwa ${yardstick}. Dieser Wert selbst kann allerdings hoch sein.`;
  } else if (band <= 15) {
    verdict = "ueber_markt";
    verdictLabel = "Über dem Markt";
    verdictDescription =
      `Deine Miete liegt über ${yardstick}. Eine genaue Mietspiegel-Prüfung kann sich lohnen.`;
  } else {
    verdict = "weit_ueber_markt";
    verdictLabel = "Deutlich über dem Markt";
    verdictDescription =
      `Deine Miete liegt klar über ${yardstick}. Eine Prüfung der Mietpreisbremse ist zu empfehlen.`;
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
  | "unter_vergleichsmiete"
  | "ortsueblich"
  | "ueber_vergleichsmiete"
  | "ueber_mietpreisbremse"
  | "ueber_spanne";

export interface MietspiegelAssessment {
  pricePerSqm: number;
  reference: RentReference;
  /** Customary local rent + 10 %: the ceiling for a new lease. */
  limit: number;
  /** €/m² above (+) or below (−) the customary local rent. */
  deviation: number;
  monthlyDeviation: number;
  yearlyDeviation: number;
  verdict: MietspiegelVerdict;
  verdictLabel: string;
  verdictDescription: string;
  /** First used after 1 October 2014, so the rent cap doesn't apply. */
  newBuildExempt: boolean;
  /** Above the ceiling, and no new-build exemption. */
  exceedsRentCap: boolean;
}

/**
 * §556f BGB exempts flats first used after 1 October 2014 from the rent cap.
 * We only know the year, so 2014 itself still counts as covered.
 */
export const RENT_CAP_EXEMPT_FROM = 2015;

const VERDICTS: Record<MietspiegelVerdict, { label: string; text: string }> = {
  unter_spanne: {
    label: "Unter dem Mietspiegel",
    text: "Deine Miete liegt unter der Spanne, die für vergleichbare Wohnungen üblich ist.",
  },
  unter_vergleichsmiete: {
    label: "Unter der Vergleichsmiete",
    text: "Deine Miete liegt innerhalb der üblichen Spanne und unter der ortsüblichen Vergleichsmiete.",
  },
  ortsueblich: {
    label: "Ortsüblich",
    text: "Deine Miete entspricht der ortsüblichen Vergleichsmiete für diesen Wohnungstyp.",
  },
  ueber_vergleichsmiete: {
    label: "Leicht über der Vergleichsmiete",
    text: "Deine Miete liegt über der Vergleichsmiete, aber innerhalb der üblichen Spanne.",
  },
  ueber_mietpreisbremse: {
    label: "Über Vergleichsmiete + 10 %",
    text: "Deine Miete liegt mehr als 10 % über der Vergleichsmiete. Je nach Ausstattung und Ausnahmen kann das gegen die Mietpreisbremse verstoßen.",
  },
  ueber_spanne: {
    label: "Über der üblichen Spanne",
    text: "Deine Miete liegt über dem, was der Mietspiegel für vergleichbare Wohnungen als üblich ausweist. Eine genaue Prüfung lohnt sich.",
  },
};

export function assessMietspiegel(
  monthlyRentEur: number,
  sizeSqm: number,
  reference: RentReference,
  buildingYear: number,
): MietspiegelAssessment {
  const pricePerSqm = monthlyRentEur / sizeSqm;
  const { lower, upper, local } = reference;
  const limit = local * 1.1;
  const deviation = pricePerSqm - local;
  const newBuildExempt = buildingYear >= RENT_CAP_EXEMPT_FROM;
  // Tolerance of a hundredth of a cent, so a rent of exactly +10 % isn't
  // pushed over the line by floating point.
  const aboveLimit = pricePerSqm - limit > 1e-4;

  let verdict: MietspiegelVerdict;
  if (pricePerSqm < lower) verdict = "unter_spanne";
  else if (pricePerSqm > upper) verdict = "ueber_spanne";
  else if (Math.abs(deviation) / local <= 0.05) verdict = "ortsueblich";
  else if (deviation < 0) verdict = "unter_vergleichsmiete";
  else if (aboveLimit && !newBuildExempt) verdict = "ueber_mietpreisbremse";
  else verdict = "ueber_vergleichsmiete";

  return {
    pricePerSqm,
    reference,
    limit,
    deviation,
    monthlyDeviation: deviation * sizeSqm,
    yearlyDeviation: deviation * sizeSqm * 12,
    verdict,
    verdictLabel: VERDICTS[verdict].label,
    verdictDescription: VERDICTS[verdict].text,
    newBuildExempt,
    exceedsRentCap: aboveLimit && !newBuildExempt,
  };
}
