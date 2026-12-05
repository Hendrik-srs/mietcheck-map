import { describe, expect, it } from "vitest";

import {
  assessFairness,
  assessMietspiegel,
  inferWestOstFromBezirk,
  type MietspiegelRow,
} from "./assess";

const row: MietspiegelRow = {
  zeileNr: 73,
  wohnlage: "mittel",
  baualterLabel: "1965 bis 1972",
  sizeSqmLabel: "ab 45 m²",
  westOst: null,
  valueLowerEurPerSqm: 5.36,
  valueMedianEurPerSqm: 6.13,
  valueUpperEurPerSqm: 8.41,
  sampleTooSmall: false,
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
  const at = (eurPerSqm: number) => assessMietspiegel(eurPerSqm * 100, 100, row);

  it("uses mean + 10 % as the Mietpreisbremse line", () => {
    expect(at(6).mietpreisbremseLimitEurPerSqm).toBeCloseTo(6.743);
  });

  it.each([
    [5.0, "unter_spanne", false],
    [5.6, "in_spanne_unten", false],
    [6.2, "in_spanne_mitte", false],
    [6.6, "in_spanne_oben", false],
    [7.5, "ueber_mietpreisbremse", true],
    [9.0, "ueber_spanne", true],
  ] as const)("%f €/m² → %s", (price, verdict, violation) => {
    const a = at(price);
    expect(a.verdict).toBe(verdict);
    expect(a.potentialMietpreisbremseViolation).toBe(violation);
  });

  it("measures deviation against the mean, per month and year", () => {
    const a = assessMietspiegel(850, 62, row);
    expect(a.deviationFromMedianEurPerSqm).toBeCloseTo(850 / 62 - 6.13);
    expect(a.yearlyDeviationFromMedian).toBeCloseTo(a.monthlyDeviationFromMedian * 12);
  });

  it("lets 'above range' win over 'above +10 %' when both apply", () => {
    const narrow = { ...row, valueUpperEurPerSqm: 6.5 };
    expect(assessMietspiegel(700, 100, narrow).verdict).toBe("ueber_spanne");
  });
});

describe("inferWestOstFromBezirk", () => {
  it.each([
    ["Pankow", "ost"],
    ["Treptow-Köpenick", "ost"],
    ["Friedrichshain-Kreuzberg", "ost"],
    ["Neukölln", "west"],
    ["Spandau", "west"],
    ["  lichtenberg ", "ost"],
  ])("%s → %s", (name, expected) => {
    expect(inferWestOstFromBezirk(name)).toBe(expected);
  });
});
