import { describe, expect, it } from "vitest";

import {
  BERLIN_ROWS,
  berlinReference,
  findBerlinRow,
  placeInRange,
  sizeLabel,
  type Wohnlage,
} from "./berlin";
import { bathroomClass, REGENSBURG_LAGE, regensburgReference } from "./regensburg";

describe("Berliner Mietspiegel 2026", () => {
  // The three flats the publication itself walks through (sections 8 and 10).
  it.each([
    ["einfach", 1910, 80, "west", 10],
    ["gut", 1987, 65, "west", 161],
    ["mittel", 1930, 60, "west", 81],
  ] as const)("%s, built %i, %i m² (%s) → row %i", (lage, year, size, side, zeile) => {
    expect(findBerlinRow(lage, year, size, side)?.zeile).toBe(zeile);
  });

  it("reproduces the official example for placing a flat in its range", () => {
    // Bath, kitchen, flat up; building and surroundings down → +20 %.
    const ref = berlinReference({
      wohnlage: "mittel",
      baujahr: 1930,
      sizeSqm: 60,
      seite: "west",
      features: { bad: 1, kueche: 1, wohnung: 1, gebaeude: -1, umfeld: -1 },
    })!;
    expect([ref.lower, ref.mean, ref.upper]).toEqual([5.9, 7.3, 9.55]);
    expect(ref.local).toBe(7.75);
  });

  it("reaches exactly the ends of the range when all five groups agree", () => {
    const row = findBerlinRow("mittel", 1930, 60, "west")!;
    const all = (v: 1 | -1) => ({ bad: v, kueche: v, wohnung: v, gebaeude: v, umfeld: v });
    expect(placeInRange(row, all(1)).local).toBe(row.upper);
    expect(placeInRange(row, all(-1)).local).toBe(row.lower);
    expect(placeInRange(row, {}).local).toBe(row.mean);
  });

  it("has exactly one answer for every location, year, size and side", () => {
    for (const wohnlage of ["einfach", "mittel", "gut"] as Wohnlage[]) {
      for (const seite of ["west", "ost"] as const) {
        for (let year = 1890; year <= 2024; year++) {
          for (const size of [20, 34.9, 35, 59.5, 60, 99, 100, 180]) {
            const hits = BERLIN_ROWS.filter(
              (r) =>
                r.wohnlage === wohnlage &&
                (r.from == null || year >= r.from) &&
                year <= r.to &&
                (r.seite == null || r.seite === seite) &&
                (r.minSqm == null || size >= r.minSqm) &&
                (r.maxSqm == null || size < r.maxSqm),
            );
            expect(hits, `${wohnlage} ${seite} ${year} ${size} m²`).toHaveLength(1);
          }
        }
      }
    }
  });

  it("splits West and Ost only between 1973 and 1990", () => {
    const at = (year: number, side: "west" | "ost") => findBerlinRow("mittel", year, 65, side)!.mean;
    expect(at(1980, "ost")).toBeLessThan(at(1980, "west"));
    expect(at(1970, "ost")).toBe(at(1970, "west"));
    expect(at(1995, "ost")).toBe(at(1995, "west"));
  });

  it("does not apply to buildings finished after 2024", () => {
    expect(findBerlinRow("mittel", 2025, 60, "west")).toBeNull();
  });

  it("labels floor-area classes in words", () => {
    expect(sizeLabel({ minSqm: null, maxSqm: 35 })).toBe("unter 35 m²");
    expect(sizeLabel({ minSqm: 35, maxSqm: 40 })).toBe("35 bis unter 40 m²");
    expect(sizeLabel({ minSqm: 120, maxSqm: null })).toBe("ab 120 m²");
    expect(sizeLabel({ minSqm: null, maxSqm: null })).toBe("alle Wohnflächen");
  });
});

describe("Mietspiegel Regensburg 2026", () => {
  it("reproduces the official worked example (section 5)", () => {
    // 75 m², 1955, Kasernenviertel, fitted kitchen, parquet, >4 storeys,
    // playground nearby, level shower, bathroom modernised in 2022 → −3 %.
    const ref = regensburgReference({
      stadtbezirk: "Kasernenviertel",
      baujahr: 1955,
      sizeSqm: 75,
      features: ["einbaukueche", "hochhaus", "spielplatz", "dusche_ebenerdig"],
      floor: "gehoben",
      modernisations: 1,
    })!;
    expect(ref.steps[0].value).toContain("10,42");
    expect(ref.steps.at(-1)!.label).toBe("Summe −3 %");
    expect(ref.local).toBe(10.11);
    expect(ref.local * 75).toBeCloseTo(758.25, 2);
  });

  it("spans ±16 % around the local rent", () => {
    const ref = regensburgReference({ stadtbezirk: "Westenviertel", baujahr: 2012, sizeSqm: 60, floor: "gehoben" })!;
    expect(ref.local).toBe(10.61); // no adjustments at all → the base rent
    expect(ref.lower).toBeCloseTo(8.91, 2);
    expect(ref.upper).toBeCloseTo(12.31, 2);
  });

  it("rates the old town above the outskirts", () => {
    const at = (stadtbezirk: string) =>
      regensburgReference({ stadtbezirk, baujahr: 1970, sizeSqm: 60 })!.local;
    expect(at("Innenstadt")).toBeGreaterThan(at("Galgenberg"));
    expect(at("Galgenberg")).toBeGreaterThan(at("Schwabelweis"));
  });

  it("knows all 18 districts", () => {
    expect(Object.keys(REGENSBURG_LAGE)).toHaveLength(18);
  });

  it("mentions the districts whose value is not uniform", () => {
    const notes = (stadtbezirk: string) =>
      regensburgReference({ stadtbezirk, baujahr: 1970, sizeSqm: 60 })!.notes;
    expect(notes("Brandlberg–Keilberg")).toHaveLength(1);
    expect(notes("Innenstadt")).toHaveLength(0);
  });

  it("is limited to 20–160 m², buildings up to 2025 and known districts", () => {
    const base = { stadtbezirk: "Innenstadt", baujahr: 1970, sizeSqm: 60 };
    expect(regensburgReference({ ...base, sizeSqm: 18 })).toBeNull();
    expect(regensburgReference({ ...base, sizeSqm: 170 })).toBeNull();
    expect(regensburgReference({ ...base, baujahr: 2026 })).toBeNull();
    expect(regensburgReference({ ...base, stadtbezirk: "Kelheim" })).toBeNull();
  });

  it("grants modernisation surcharges only to buildings before 2010", () => {
    const at = (baujahr: number, modernisations: number) =>
      regensburgReference({ stadtbezirk: "Westenviertel", baujahr, sizeSqm: 60, modernisations, features: modernisations ? ["innentueren"] : [] })!.local;
    expect(at(2012, 3)).toBe(at(2012, 0));
    expect(at(1980, 3)).toBeGreaterThan(at(1980, 0));
  });

  it("turns bathroom points into the four official classes", () => {
    expect([-1, 0, 1, 2, 3, 4].map((p) => bathroomClass(p).pct)).toEqual([-4, 0, 4, 4, 8, 8]);
  });
});
