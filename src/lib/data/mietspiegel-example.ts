import { findBerlinRow, sizeLabel, WOHNLAGE_LABEL } from "@/lib/mietspiegel/berlin";

/**
 * One real Mietspiegel row for the landing-page explainer — a typical
 * post-war flat (mittlere Wohnlage, Baujahr 1965, 62 m²). Looked up with the
 * same function the Fairness-Check uses, so the illustration can never show
 * a number the check itself wouldn't.
 */
const row = findBerlinRow("mittel", 1965, 62, "west")!;

export const MIETSPIEGEL_EXAMPLE = {
  wohnlage: WOHNLAGE_LABEL[row.wohnlage],
  baualterLabel: row.baujahr,
  sizeSqmLabel: sizeLabel(row),
  lower: row.lower,
  median: row.mean,
  upper: row.upper,
};

export type MietspiegelExample = typeof MIETSPIEGEL_EXAMPLE;
