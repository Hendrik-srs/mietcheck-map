/**
 * What every Mietspiegel boils down to for one flat, whatever its method.
 *
 * Berlin prints a table and lets features move a flat within the row's
 * range; Regensburg prints a base rent and adds percentages. Both end in a
 * customary local rent with a range around it, which is all the scoring and
 * the result page need to know.
 */
export interface RentReference {
  /** "Berliner Mietspiegel 2026" */
  edition: string;
  /** Range and centre of comparable flats, €/m² net cold. */
  lower: number;
  mean: number;
  upper: number;
  /**
   * Customary comparative rent for *this* flat. Equals `mean` until the
   * tenant describes the flat's features.
   */
  local: number;
  /** One line naming the flat type: size, age, location. */
  basis: string;
  /** Where to look it up in the publication. */
  locator: string;
  /** The calculation, line by line, so it can be checked by hand. */
  steps: ReferenceStep[];
  /** Things the reader should know before relying on the number. */
  notes: string[];
}

export interface ReferenceStep {
  label: string;
  value: string;
}

/** Round to cents the way the publications do, without float residue. */
export function cents(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

const EUR2 = new Intl.NumberFormat("de-DE", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export const eurPerSqm = (value: number) => `${EUR2.format(value)} €/m²`;

export const signedPct = (value: number) =>
  value === 0 ? "±0 %" : `${value > 0 ? "+" : "−"}${Math.abs(value)} %`;
