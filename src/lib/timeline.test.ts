import { describe, expect, it } from "vitest";

import { buildTimeline, cagrPct, changePct, rankDistricts, valueAt, type TimelineRow } from "./timeline";

const rows: TimelineRow[] = [
  { districtId: "a", districtName: "Mitte", year: 2012, median: 8, sampleSize: 100 },
  { districtId: "a", districtName: "Mitte", year: 2013, median: 10, sampleSize: 110 },
  { districtId: "b", districtName: "Spandau", year: 2012, median: 6, sampleSize: 50 },
  { districtId: "b", districtName: "Spandau", year: 2013, median: 7, sampleSize: null },
  { districtId: "c", districtName: "Neukölln", year: 2013, median: 9, sampleSize: 80 },
  { districtId: "c", districtName: "Neukölln", year: 2012, median: Number.NaN, sampleSize: 0 },
];

describe("buildTimeline", () => {
  const t = buildTimeline(rows);

  it("collects sorted years and German-sorted districts", () => {
    expect(t.years).toEqual([2012, 2013]);
    expect(t.districts.map((d) => d.name)).toEqual(["Mitte", "Neukölln", "Spandau"]);
  });

  it("skips non-finite medians instead of poisoning the mean", () => {
    const neukoelln = t.districts.find((d) => d.id === "c")!;
    expect(neukoelln.values[2012]).toBeUndefined();
    expect(t.cityMean[2012]).toBeCloseTo((8 + 6) / 2);
    expect(t.cityMean[2013]).toBeCloseTo((10 + 7 + 9) / 3);
  });
});

describe("changePct / cagrPct", () => {
  it("handles growth and missing values", () => {
    expect(changePct(8, 10)).toBeCloseTo(25);
    expect(changePct(undefined, 10)).toBeNull();
    expect(changePct(0, 10)).toBeNull();
  });

  it("compounds annually", () => {
    // Doubling over 13 years ≈ 5.47 % per year.
    expect(cagrPct(7, 14, 13)).toBeCloseTo(5.476, 2);
    expect(cagrPct(7, 14, 0)).toBeNull();
  });
});

describe("valueAt", () => {
  const series = { 2012: 8, 2013: 10, 2015: 14 };

  it("interpolates linearly between observations", () => {
    expect(valueAt(series, 2012.5)).toBeCloseTo(9);
    expect(valueAt(series, 2014)).toBeCloseTo(12); // across a gap
  });

  it("clamps outside the observed range", () => {
    expect(valueAt(series, 2000)).toBe(8);
    expect(valueAt(series, 2030)).toBe(14);
  });

  it("returns null for an empty series", () => {
    expect(valueAt({}, 2013)).toBeNull();
  });
});

describe("rankDistricts", () => {
  it("orders by the year's value and attaches change since the first year", () => {
    const ranked = rankDistricts(buildTimeline(rows), 2013);
    expect(ranked.map((r) => [r.name, r.rank])).toEqual([
      ["Mitte", 1],
      ["Neukölln", 2],
      ["Spandau", 3],
    ]);
    expect(ranked[0].change).toBeCloseTo(25);
    expect(ranked[1].change).toBeNull(); // no 2012 value
  });
});
