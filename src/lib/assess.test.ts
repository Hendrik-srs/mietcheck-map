import { describe, expect, it } from "vitest";

import { assessFairness, assessMietspiegel } from "./assess";
import type { RentReference } from "./mietspiegel/types";

const reference: RentReference = {
  edition: "Testspiegel",
  lower: 5.36,
  mean: 6.13,
  upper: 8.41,
  local: 6.13,
  basis: "ab 45 m², Baujahr 1965 bis 1972, mittlere Wohnlage",
  locator: "Zeile 89",
  steps: [],
  notes: [],
};

describe("assessFairness (market comparison)", () => {
  it("computes price per m², deviation and overpay", () => {
    const a = assessFairness(1000, 50, 16);
    expect(a.pricePerSqm).toBe(20);
    expect(a.deviationPct).toBeCloseTo(25);
    expect(a.monthlyOverpay).toBeCloseTo(200);
    expect(a.yearlyOverpay).toBeCloseTo(2400);
  });

  it.each([
    [700, "guenstig"], // 14 €/m², -12.5 %
    [800, "marktueblich"], // 16 €/m², 0 %
    [840, "marktueblich"], // +5 % is still inside the band
    [880, "ueber_markt"], // +10 %
    [960, "weit_ueber_markt"], // +20 %
  ])("rent %i € on 50 m² vs 16 €/m² → %s", (rent, verdict) => {
    expect(assessFairness(rent, 50, 16).verdict).toBe(verdict);
  });

  it("reports a negative overpay when below the median", () => {
    expect(assessFairness(500, 50, 16).monthlyOverpay).toBeLessThan(0);
  });
});

describe("assessMietspiegel (legal yardstick)", () => {
  const at = (eurPerSqm: number, year = 1970) =>
    assessMietspiegel(eurPerSqm * 100, 100, reference, year);

  it("uses the customary rent + 10 % as the ceiling", () => {
    expect(at(6).limit).toBeCloseTo(6.743);
  });

  it.each([
    [5.0, "unter_spanne", false],
    [5.6, "unter_vergleichsmiete", false],
    [6.0, "ortsueblich", false],
    [6.2, "ortsueblich", false],
    [6.6, "ueber_vergleichsmiete", false],
    [7.5, "ueber_mietpreisbremse", true],
    [9.0, "ueber_spanne", true],
  ] as const)("%f €/m² → %s", (price, verdict, exceeds) => {
    const a = at(price);
    expect(a.verdict).toBe(verdict);
    expect(a.exceedsRentCap).toBe(exceeds);
  });

  it("does not flag a rent of exactly + 10 %", () => {
    const round = { ...reference, local: 10, mean: 10, lower: 8, upper: 14 };
    expect(assessMietspiegel(1100, 100, round, 1970).exceedsRentCap).toBe(false);
    expect(assessMietspiegel(1101, 100, round, 1970).exceedsRentCap).toBe(true);
  });

  it("exempts buildings first used after October 2014 from the rent cap", () => {
    expect(at(7.5, 2014).exceedsRentCap).toBe(true);
    expect(at(7.5, 2015).exceedsRentCap).toBe(false);
    expect(at(7.5, 2015).newBuildExempt).toBe(true);
    expect(at(7.5, 2015).verdict).toBe("ueber_vergleichsmiete");
    // Above the range stays above the range, exemption or not.
    expect(at(9, 2020).verdict).toBe("ueber_spanne");
  });

  it("measures against the flat's own comparative rent, not the row's mean", () => {
    const wellEquipped = { ...reference, local: 7.5 };
    expect(assessMietspiegel(750, 100, wellEquipped, 1970).verdict).toBe("ortsueblich");
    expect(assessMietspiegel(750, 100, reference, 1970).verdict).toBe("ueber_mietpreisbremse");
  });

  it("reports the deviation per month and year", () => {
    const a = assessMietspiegel(850, 62, reference, 1965);
    expect(a.deviation).toBeCloseTo(850 / 62 - 6.13);
    expect(a.yearlyDeviation).toBeCloseTo(a.monthlyDeviation * 12);
  });
});
